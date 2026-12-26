import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { migrate, openFromEnv, type Db } from "./core/db";
import * as A from "./core/auth";
import { sendQueued } from "./core/events";
import { can, type Permission } from "./core/staff";
import type { User } from "./core/types";
import { sendMail } from "./mail";
import { TERMS_VERSION } from "./policies";

const g = globalThis as unknown as { __db?: Promise<Db> };
export function getDb(): Promise<Db> {
  return (g.__db ??= (async () => {
    const db = await openFromEnv();
    if (!process.env.DATABASE_URL) await migrate(db); // hosted databases are migrated by `npm run setup`
    return db;
  })().catch((e) => { g.__db = undefined; throw e; }));
}

const COOKIE = "ke_session";
export const sessionToken = async () => (await cookies()).get(COOKIE)?.value ?? null;
export async function startSession(userId: string, verified = true) {
  const t = await A.createSession(await getDb(), userId, verified);
  (await cookies()).set(COOKIE, t, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: A.SESSION_DAYS * 86400,
    secure: (process.env.APP_URL ?? "").startsWith("https://") || !!process.env.VERCEL,
  });
}
export async function stopSession() {
  const t = await sessionToken();
  if (t) await A.endSession(await getDb(), t);
  (await cookies()).delete(COOKIE);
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
  if (!staffReady(u)) redirect("/admin/account?setup=1");
  return u;
}
/** Online, owner and staff must have two-step login on before they can do anything. */
export const staffReady = (u: User) => u.two_step || !(process.env.DATABASE_URL || process.env.REQUIRE_TWO_STEP === "on");
export async function requireStaff(permission?: Permission, settingUp = false) {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (u.role === "customer") redirect("/dashboard");
  if (!settingUp && !staffReady(u)) redirect("/admin/account?setup=1");
  if (permission && !can(u, permission)) redirect("/admin?denied=1");
  return u;
}
/** After any change: refresh what is on screen and send waiting emails without holding up the reply. */
export function changed() {
  revalidatePath("/", "layout");
  after(async () => { await sendQueued(await getDb(), sendMail).catch((e) => console.error("Email queue", e)); });
}
export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}
