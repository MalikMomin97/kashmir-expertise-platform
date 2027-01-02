import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { migrate, openFromEnv, type Db } from "./core/db";
import * as A from "./core/auth";
import { sendPushes } from "./core/notices";
import { can, type Permission } from "./core/staff";
import type { User } from "./core/types";
import { TERMS_VERSION } from "./policies";

const g = globalThis as unknown as { __db?: Promise<Db> };
export function getDb(): Promise<Db> {
  return (g.__db ??= (async () => {
    const db = await openFromEnv();
    if (!process.env.DATABASE_URL) await migrate(db); // hosted databases are migrated by `npm run setup`
    return db;
  })().catch((e) => { g.__db = undefined; throw e; }));
}

/** Online, the browser itself enforces this name: only this exact site can set the cookie, and only over HTTPS. */
const SECURE = (process.env.APP_URL ?? "").startsWith("https://") || !!process.env.VERCEL, COOKIE = SECURE ? "__Host-ke_session" : "ke_session";
const OPTIONS = { httpOnly: true, sameSite: "lax", path: "/", secure: SECURE } as const;
export const sessionToken = async () => (await cookies()).get(COOKIE)?.value ?? null;
export async function startSession(userId: string) {
  const t = await A.createSession(await getDb(), userId);
  (await cookies()).set(COOKIE, t, { ...OPTIONS, maxAge: A.SESSION_DAYS * 86400 });
}
export async function stopSession() {
  const t = await sessionToken();
  if (t) await A.endSession(await getDb(), t);
  (await cookies()).set(COOKIE, "", { ...OPTIONS, maxAge: 0 }); // a plain delete leaves out Secure, and the browser would ignore it
}
export const currentUser = cache(async () => {
  const t = await sessionToken();
  return t ? A.sessionUser(await getDb(), t) : null;
});
/** Every page and action calls one of these itself; layouts alone do not protect anything. */
export async function requireCustomer() {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (u.role !== "customer") redirect("/admin");
  if (u.terms_version !== TERMS_VERSION) redirect("/accept-terms");
  return u;
}
export async function requireOwner() {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (u.role !== "owner") redirect(u.role === "staff" ? "/admin" : "/dashboard");
  return u;
}
export async function requireStaff(permission?: Permission) {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (u.role === "customer") redirect("/dashboard");
  if (permission && !can(u, permission)) redirect("/admin?denied=1");
  return u;
}
/** After any change: refresh what is on screen and send waiting alerts without holding up the reply. */
export function changed() {
  revalidatePath("/", "layout");
  after(async () => {
    const { push } = await import("./push");
    await sendPushes(await getDb(), push).catch((e) => console.error("Alerts", e));
  });
}
export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}
