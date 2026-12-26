import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Db } from "./db.ts";
import { allow, fail, sha, SESSION_DAYS, type Result } from "./auth.ts";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function encode(b: Buffer) { let bits = "", out = ""; for (const x of b) bits += x.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) out += ALPHABET[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; }
function decode(s: string) { let bits = ""; for (const c of s) bits += ALPHABET.indexOf(c).toString(2).padStart(5, "0"); return Buffer.from(bits.match(/.{8}/g)!.map((x) => parseInt(x, 2))); }
export function codeAt(secret: string, step: number) {
  const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", decode(secret)).update(m).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
/** Accepts the current 30 seconds and one step either side. Returns the step used. */
export function matchStep(secret: string, code: string, now = Date.now()): number | null {
  const c = code.replace(/\s/g, ""), step = Math.floor(now / 30000);
  if (!/^\d{6}$/.test(c)) return null;
  for (const s of [step, step - 1, step + 1]) if (timingSafeEqual(Buffer.from(codeAt(secret, s)), Buffer.from(c))) return s;
  return null;
}
const WRONG = "That code is not right. Check the time on your phone and try the newest code.";

export async function beginTotp(db: Db, userId: string): Promise<string> {
  const [u] = await db.query("update users set totp_pending=coalesce(totp_pending,$2) where id=$1 returning totp_pending", [userId, encode(randomBytes(20))]);
  return u.totp_pending;
}
export async function enableTotp(db: Db, userId: string, code: string, keep: string): Promise<Result> {
  if (!(await allow(db, `totp:${userId}`, 8, 15))) return fail("code", "Too many attempts. Please wait 15 minutes.");
  const [u] = await db.query("select totp_pending, totp_secret from users where id=$1", [userId]);
  if (u.totp_secret) return fail("code", "Two-step login is already on.");
  const step = u.totp_pending ? matchStep(u.totp_pending, code) : null;
  if (step === null) return fail("code", WRONG);
  await db.tx(async (q) => {
    await q.query("update users set totp_secret=totp_pending, totp_pending=null, totp_last_step=$2::int where id=$1", [userId, step]);
    await q.query("delete from sessions where user_id=$1 and token_hash<>$2", [userId, sha(keep)]);
  });
  return { ok: true };
}
/** Turns a password-only session into a full one. Each code works once. */
export async function verifyTotp(db: Db, token: string, code: string): Promise<Result> {
  const [u] = await db.query("select u.id, u.totp_secret from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and not s.verified and s.expires_at>now() and u.status='active'", [sha(token)]);
  if (!u?.totp_secret) return fail("code", "Please sign in again.");
  if (!(await allow(db, `totp:${u.id}`, 8, 15))) return fail("code", "Too many attempts. Please wait 15 minutes.");
  const step = matchStep(u.totp_secret, code);
  if (step === null) return fail("code", WRONG);
  const used = await db.query("update users set totp_last_step=$2::int where id=$1 and totp_last_step<$2::int returning id", [u.id, step]);
  if (!used.length) return fail("code", "That code was already used. Wait for the next one.");
  await db.query("update sessions set verified=true, expires_at=now() + make_interval(days => $2::int) where token_hash=$1", [sha(token), SESSION_DAYS]);
  return { ok: true };
}
