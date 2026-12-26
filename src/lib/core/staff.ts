import { randomBytes } from "node:crypto";
import { z } from "zod";
import { json, type Db } from "./db.ts";
import { fail, register, type Result } from "./auth.ts";
import { log } from "./events.ts";
import type { User } from "./types.ts";

export const PERMISSIONS = {
  orders: "See and work on orders", quotes: "Send quotes and set delivery charges", refunds: "Cancel orders and refund", services: "Change services and prices",
  customers: "See and block customers", wallet: "See and adjust wallets", support: "Answer support tickets", bookings: "Manage visits", reports: "See reports",
} as const;
export type Permission = keyof typeof PERMISSIONS;
export const can = (u: Pick<User, "role" | "permissions">, p: Permission) => u.role === "owner" || (u.role === "staff" && u.permissions.includes(p));
const clean = (p: string[]) => [...new Set(p)].filter((x) => Object.hasOwn(PERMISSIONS, x));
const list = (p: string[]) => p.map((x) => PERMISSIONS[x as Permission]).join(", ") || "none";

export async function addStaff(db: Db, by: string, raw: { name: string; email: string; mobile: string; permissions: string[] }): Promise<Result<{ password: string }>> {
  const password = randomBytes(9).toString("base64url"), perms = clean(raw.permissions);
  const r = await register(db, { ...raw, shop_name: "", password }, "staff");
  if (!r.ok) return r;
  await db.tx(async (q) => {
    await q.query("update users set permissions=$2::text::jsonb where id=$1", [r.userId, json(perms)]);
    await log(q, by, "Added staff", raw.name.trim(), `Can: ${list(perms)}`);
  });
  return { ok: true, password };
}
export async function updateStaff(db: Db, by: string, id: string, change: { permissions?: string[]; blocked?: boolean; resetTwoStep?: boolean }): Promise<Result> {
  if (!z.uuid().safeParse(id).success) return fail("form", "This staff member could not be found.");
  return db.tx(async (q) => {
    const [s] = await q.query<User>("select * from users where id=$1 and role='staff' for update", [id]);
    if (!s) return fail("form", "This staff member could not be found.");
    if (change.permissions) {
      const p = clean(change.permissions);
      await q.query("update users set permissions=$2::text::jsonb where id=$1", [id, json(p)]);
      await log(q, by, "Changed staff access", s.name, `From: ${list(s.permissions)}. To: ${list(p)}`);
    }
    if (change.blocked !== undefined) {
      await q.query("update users set status=$2 where id=$1", [id, change.blocked ? "blocked" : "active"]);
      await log(q, by, change.blocked ? "Blocked staff" : "Unblocked staff", s.name);
    }
    if (change.resetTwoStep) {
      await q.query("update users set totp_secret=null, totp_pending=null where id=$1", [id]);
      await log(q, by, "Reset two-step login", s.name);
    }
    if (change.blocked || change.resetTwoStep) await q.query("delete from sessions where user_id=$1", [id]);
    return { ok: true as const };
  });
}
export const listStaff = (db: Db) => db.query<User>("select id,name,email,mobile,shop_name,role,status,created_at,wallet_paise,permissions,totp_secret is not null two_step from users where role='staff' order by name");
/** People an order can be given to. */
export const workers = (db: Db) => db.query<{ id: string; name: string }>("select id,name from users where status='active' and (role='owner' or (role='staff' and permissions ? 'orders')) order by name");
