import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { uniqueViolation, type Db } from "./db.ts";
import type { User } from "./types.ts";

const scrypt = (pw: string, salt: Buffer) => new Promise<Buffer>((ok, no) =>
  scryptCb(pw.normalize("NFKC"), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const token = () => randomBytes(32).toString("base64url");

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}:${(await scrypt(pw, salt)).toString("base64")}`;
}
export async function checkPassword(pw: string, stored: string) {
  const [salt, key] = stored.split(":").map((x) => Buffer.from(x, "base64"));
  return timingSafeEqual(await scrypt(pw, salt), key);
}
const DUMMY = `${Buffer.alloc(16).toString("base64")}:${Buffer.alloc(64).toString("base64")}`;

export const mobileSchema = z.string().transform((s) => s.replace(/[\s-]/g, "").replace(/^(\+91|0)(?=\d{10}$)/, ""))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number."));
export const passwordSchema = z.string().min(8, "Use at least 8 characters.").max(200, "Use fewer than 200 characters.");
export const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(100),
  mobile: mobileSchema,
  shop_name: z.string().trim().max(120).transform((s) => s || null),
});
export const registerSchema = profileSchema.extend({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  password: passwordSchema,
});
export type Result<T = object> = ({ ok: true } & T) | { ok: false; errors: Record<string, string> };
export const fail = (field: string, msg: string) => ({ ok: false as const, errors: { [field]: msg } });
export const zodErrors = (e: z.ZodError) => {
  const errors: Record<string, string> = {};
  for (const i of e.issues) errors[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false as const, errors };
};
const duplicate = (e: unknown) => {
  const c = uniqueViolation(e);
  if (c?.includes("email")) return fail("email", "An account with this email already exists. Try signing in.");
  if (c?.includes("mobile")) return fail("mobile", "An account with this mobile number already exists.");
  throw e;
};

export async function register(db: Db, raw: unknown, role: User["role"] = "customer"): Promise<Result<{ userId: string }>> {
  const p = registerSchema.safeParse(raw);
  if (!p.success) return zodErrors(p.error);
  const d = p.data;
  try {
    const [u] = await db.query("insert into users(name,mobile,email,password_hash,shop_name,role) values ($1,$2,$3,$4,$5,$6) returning id",
      [d.name, d.mobile, d.email, await hashPassword(d.password), d.shop_name, role]);
    return { ok: true, userId: u.id };
  } catch (e) { return duplicate(e); }
}

export async function updateProfile(db: Db, userId: string, raw: unknown): Promise<Result> {
  const p = profileSchema.safeParse(raw);
  if (!p.success) return zodErrors(p.error);
  try {
    await db.query("update users set name=$2, mobile=$3, shop_name=$4 where id=$1", [userId, p.data.name, p.data.mobile, p.data.shop_name]);
    return { ok: true };
  } catch (e) { return duplicate(e); }
}

/** Counts this attempt first, then compares, so parallel attempts cannot slip under the limit. */
export async function allow(db: Db, key: string, limit: number, minutes: number) {
  await db.query("delete from rate_events where created_at < now() - interval '1 day'");
  await db.query("insert into rate_events(key) values ($1)", [key]);
  const [r] = await db.query("select count(*)::int n from rate_events where key=$1 and created_at > now() - make_interval(mins => $2::int)", [key, minutes]);
  return r.n <= limit;
}

export async function login(db: Db, email: string, password: string, ip: string): Promise<Result<{ userId: string; role: User["role"]; twoStep: boolean }>> {
  email = email.trim().toLowerCase();
  const key = `login:${sha(email)}`;
  const okIp = await allow(db, `login-ip:${sha(ip)}`, 50, 15);
  if (!(await allow(db, key, 8, 15)) || !okIp) return fail("form", "Too many attempts. Please wait 15 minutes and try again.");
  const [u] = await db.query("select id, password_hash, status, role, totp_secret from users where email=$1", [email]);
  const good = await checkPassword(password, u?.password_hash ?? DUMMY);
  if (!u || !good) return fail("form", "The email or password is incorrect.");
  if (u.status === "blocked") return fail("form", "This account is blocked. Please contact Kashmir Expertise.");
  await db.query("delete from rate_events where key=$1", [key]);
  return { ok: true, userId: u.id, role: u.role, twoStep: !!u.totp_secret };
}

export const SESSION_DAYS = 14;
export async function createSession(db: Db, userId: string, verified = true) {
  const t = token();
  await db.query("delete from sessions where expires_at < now()");
  await db.query("insert into sessions(token_hash,user_id,verified,expires_at) values ($1,$2,$4, now() + case when $4 then make_interval(days => $3::int) else interval '10 minutes' end)", [sha(t), userId, SESSION_DAYS, verified]);
  return t;
}
export async function sessionUser(db: Db, t: string): Promise<User | null> {
  const [u] = await db.query<User>(`select u.id,u.name,u.mobile,u.email,u.shop_name,u.role,u.status,u.created_at,u.wallet_paise,
    u.permissions,u.totp_secret is not null two_step,u.terms_version
    from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at > now() and s.verified and u.status='active'`, [sha(t)]);
  return u ?? null;
}
export const endSession = (db: Db, t: string) => db.query("delete from sessions where token_hash=$1", [sha(t)]);

export async function changePassword(db: Db, userId: string, current: string, next: string, keep: string): Promise<Result> {
  const p = passwordSchema.safeParse(next);
  if (!p.success) return fail("password", p.error.issues[0].message);
  if (!(await allow(db, `pw:${userId}`, 8, 15))) return fail("current", "Too many attempts. Please wait 15 minutes.");
  const [u] = await db.query("select password_hash from users where id=$1", [userId]);
  if (!(await checkPassword(current, u.password_hash))) return fail("current", "Your current password is incorrect.");
  const hash = await hashPassword(next);
  await db.tx(async (q) => {
    await q.query("update users set password_hash=$2 where id=$1", [userId, hash]);
    await q.query("delete from sessions where user_id=$1 and token_hash<>$2", [userId, sha(keep)]);
    await q.query("delete from password_resets where user_id=$1", [userId]);
  });
  return { ok: true };
}

/** Returns a token only when a mail should be sent; the caller always shows the same message. */
export async function requestReset(db: Db, rawEmail: string, ip: string) {
  const email = rawEmail.trim().toLowerCase();
  if (!(await allow(db, `reset-ip:${sha(ip)}`, 20, 60)) || !(await allow(db, `reset:${sha(email)}`, 3, 60))) return null;
  const [u] = await db.query("select id, name, email from users where email=$1 and status='active'", [email]);
  if (!u) return null;
  const t = token();
  await db.query("insert into password_resets(token_hash,user_id,expires_at) values ($1,$2, now() + interval '1 hour')", [sha(t), u.id]);
  return { token: t, name: u.name as string, email: u.email as string };
}
export async function resetPassword(db: Db, t: string, next: string): Promise<Result> {
  const p = passwordSchema.safeParse(next);
  if (!p.success) return fail("password", p.error.issues[0].message);
  const hash = await hashPassword(next);
  return db.tx(async (q) => {
    const [r] = await q.query("update password_resets set used_at=now() where token_hash=$1 and used_at is null and expires_at > now() returning user_id", [sha(t)]);
    if (!r) return fail("form", "This link has expired or was already used. Please request a new one.");
    await q.query("update users set password_hash=$2 where id=$1", [r.user_id, hash]);
    await q.query("delete from sessions where user_id=$1", [r.user_id]);
    await q.query("delete from password_resets where user_id=$1", [r.user_id]);
    return { ok: true as const };
  });
}
