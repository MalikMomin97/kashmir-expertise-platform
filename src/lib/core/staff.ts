import { randomBytes } from "node:crypto";
import { z } from "zod";
import { json, type Db } from "./db.ts";
import { fail, newPassword, register, type Result } from "./auth.ts";
import { log } from "./events.ts";
import { lockSharing, OPEN, shareOut } from "./share.ts";
import type { User } from "./types.ts";

export const PERMISSIONS = {
  orders: "See and work on orders", quotes: "Send quotes and set delivery charges", refunds: "Cancel orders and refund", services: "Change services and prices",
  customers: "See and block customers", wallet: "Mark orders as paid and see payments", support: "Answer support tickets", reports: "See reports",
} as const;
export type Permission = keyof typeof PERMISSIONS;
export const can = (u: Pick<User, "role" | "permissions">, p: Permission) => u.role === "owner" || (u.role === "staff" && u.permissions.includes(p));
const clean = (p: string[]) => [...new Set(p)].filter((x) => Object.hasOwn(PERMISSIONS, x));
const list = (p: string[]) => p.map((x) => PERMISSIONS[x as Permission]).filter(Boolean).join(", ") || "none";

/** `confirmed` false means they must set their password from the emailed link before they can sign in or get orders. */
export async function addStaff(db: Db, by: string, raw: { name: string; email: string; mobile: string; permissions: string[] }, confirmed = true): Promise<Result<{ userId: string; password: string }>> {
  const password = newPassword(), perms = clean(raw.permissions);
  const r = await register(db, { ...raw, shop_name: "", password }, "staff", confirmed);
  if (!r.ok) return r;
  await db.tx(async (q) => {
    await q.query("update users set permissions=$2::text::jsonb where id=$1", [r.userId, json(perms)]);
    await log(q, by, "Added staff", raw.name.trim(), `Can: ${list(perms)}`);
    await shareOut(q);
  });
  return { ok: true, userId: r.userId, password };
}
export async function updateStaff(db: Db, by: string, id: string, change: { permissions?: string[]; blocked?: boolean }): Promise<Result> {
  if (!z.uuid().safeParse(id).success) return fail("form", "This staff member could not be found.");
  return db.tx(async (q) => {
    await lockSharing(q); // before the staff row, the same order as a new order takes them
    const [s] = await q.query<User>("select * from users where id=$1 and role='staff' for no key update", [id]);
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
    if (change.blocked) await q.query("delete from sessions where user_id=$1", [id]);
    // Someone who can no longer work on orders passes theirs on.
    await q.query(`update orders o set assigned_to=null where assigned_to=$1 and ${OPEN} and not exists (select 1 from users where id=$1 and status='active' and permissions ? 'orders')`, [id]);
    await shareOut(q);
    return { ok: true as const };
  });
}
export const listStaff = (db: Db) => db.query<User & { confirmed: boolean }>("select id,name,email,mobile,shop_name,role,status,created_at,permissions,email_verified_at is not null confirmed from users where role='staff' order by name");
/** People an order can be given to, with how many open orders each has. */
export const workers = (db: Db) => db.query<{ id: string; name: string; role: string; open: number }>(`select u.id,u.name,u.role,(select count(*)::int from orders o where o.assigned_to=u.id and ${OPEN}) open
  from users u where u.status='active' and u.email_verified_at is not null and (u.role='owner' or (u.role='staff' and u.permissions ? 'orders')) order by u.name`);
