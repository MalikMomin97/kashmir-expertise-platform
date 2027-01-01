"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as A from "@/lib/core/auth";
import * as O from "@/lib/core/orders";
import * as Qt from "@/lib/core/quotes";
import * as Pay from "@/lib/core/payments";
import { parseRupees, rupees } from "@/lib/core/pricing";
import { listQuery } from "@/lib/core/service-list";
import { deleteService, saveService, setServiceActive } from "@/lib/core/services";
import { sendMail } from "@/lib/mail";
import { confirmMail, inviteMail, paidMail, resetMail } from "@/lib/core/email";
import { z } from "zod";
import * as X from "@/lib/core/workflow";
import * as S from "@/lib/core/staff";
import { log } from "@/lib/core/events";
import { shareOut } from "@/lib/core/share";
import { getSettings, saveSettings } from "@/lib/core/settings";
import { TERMS_VERSION } from "@/lib/policies";
import { runDaily } from "@/lib/daily";
import { purgeFiles } from "@/lib/core/daily";
import { remove } from "@/lib/storage";
import { changed, requireStaff, clientIp, getDb, requireCustomer, requireOwner, sessionToken, startSession, stopSession, currentUser } from "@/lib/server";

export type FormState = { errors?: Record<string, string>; message?: string; values?: Record<string, string> };
const str = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const MISMATCH = { errors: { confirm: "The two passwords do not match." } };

export async function loginAction(_: FormState, f: FormData): Promise<FormState> {
  const email = str(f, "email");
  const r = await A.login(await getDb(), email, str(f, "password").slice(0, 200), await clientIp());
  if (!r.ok) { if (r.confirm) await sendConfirm(r.confirm); return { errors: r.errors, values: { email } }; }
  await startSession(r.userId);
  redirect(r.role === "customer" ? "/dashboard" : "/admin");
}
const site = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
async function sendConfirm(userId: string) {
  const db = await getDb(), c = await A.startEmailCheck(db, userId);
  if (c) after(async () => sendMail(c.email, confirmMail(c.name, `${site()}/verify-email?token=${c.token}`), await getSettings(db))
    .catch((e) => console.error("Confirmation email failed", e)));
}
export async function verifyEmailAction(_: FormState, f: FormData): Promise<FormState> {
  const db = await getDb(), u = await A.confirmEmail(db, str(f, "token").slice(0, 200));
  if (!u) return { errors: { form: "This link has expired or was already used. Sign in with your email and password and we will send a new one." } };
  if (u.role !== "customer") { // staff sign in with their own password
    await db.tx(shareOut);
    changed();
    redirect("/login?confirmed=1");
  }
  await startSession(u.id);
  redirect("/dashboard");
}
export async function registerAction(_: FormState, f: FormData): Promise<FormState> {
  const values = { name: str(f, "name"), mobile: str(f, "mobile"), email: str(f, "email"), shop_name: str(f, "shop_name") };
  if (str(f, "terms") !== "on") return { errors: { terms: "Please read and accept these to continue." }, values };
  const db = await getDb();
  if (!(await A.allow(db, `register-ip:${A.sha(await clientIp())}`, 20, 60))) return { errors: { form: "Too many attempts. Please try again in an hour." }, values };
  // Nobody knows this first password. The customer sets their own from the emailed link, which also confirms the email.
  const r = await A.register(db, { ...values, password: A.newPassword() }, "customer", false);
  if (!r.ok) return { errors: r.errors, values };
  await db.query("update users set terms_version=$2, terms_accepted_at=now() where id=$1", [r.userId, TERMS_VERSION]);
  const i = (await A.startInvite(db, r.userId))!;
  try { await sendMail(i.email, inviteMail(i.name, `${site()}/set-password?token=${i.token}`, false), await getSettings(db)); }
  catch (e) { // without the email the account is of no use, so the customer can simply try again
    console.error("Welcome email failed", e);
    await db.query("delete from users where id=$1 and email_verified_at is null", [r.userId]);
    return { errors: { form: "We could not send the email, so your account was not created. Please check the address and try again, or call us." }, values };
  }
  redirect("/check-email");
}
export async function logoutAction() { await stopSession(); redirect("/login"); }

export async function forgotAction(_: FormState, f: FormData): Promise<FormState> {
  const db = await getDb(), r = await A.requestReset(db, str(f, "email").slice(0, 200), await clientIp());
  if (r) after(async () => sendMail(r.email, resetMail(r.name, `${site()}/reset-password?token=${r.token}`), await getSettings(db))
    .catch((e) => console.error("Password reset email failed", e)));
  return { message: "If that email has an account, a reset link is on its way. It works for one hour." };
}
export async function resetAction(_: FormState, f: FormData): Promise<FormState> {
  if (str(f, "password") !== str(f, "confirm")) return MISMATCH;
  const db = await getDb(), r = await A.resetPassword(db, str(f, "token"), str(f, "password"));
  if (!r.ok) return { errors: r.errors };
  await db.tx(shareOut); // a reset also confirms the email, so a new staff member can now get orders
  changed();
  await stopSession();
  redirect(str(f, "first") ? "/login?ready=1" : "/login?reset=1");
}
export async function profileAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer();
  const values = { name: str(f, "name"), mobile: str(f, "mobile"), shop_name: str(f, "shop_name") };
  const r = await A.updateProfile(await getDb(), u.id, values);
  if (!r.ok) return { errors: r.errors, values };
  changed();
  return { message: "Profile saved.", values };
}
export async function passwordAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await currentUser();
  const t = await sessionToken();
  if (!u || !t) redirect("/login");
  if (str(f, "password") !== str(f, "confirm")) return MISMATCH;
  const r = await A.changePassword(await getDb(), u.id, str(f, "current").slice(0, 200), str(f, "password"), t);
  return r.ok ? { message: "Password changed. Other devices have been signed out." } : { errors: r.errors };
}
export async function saveOrderAction(data: unknown, submit: boolean) {
  const u = await requireCustomer();
  const r = await O.saveOrder(await getDb(), u.id, data, submit);
  if (!r.ok) { revalidatePath("/order/[serviceId]", "page"); return { errors: r.errors }; }
  changed();
  redirect(`/orders/${r.id}?saved=${submit ? "submitted" : "draft"}`);
}
export async function deleteDraftAction(f: FormData) {
  const u = await requireCustomer();
  await O.deleteDraft(await getDb(), u.id, str(f, "id"));
  redirect("/orders");
}
const servicesAt = (back: string, done: string) => { const p = listQuery(String(back)); p.set(done, "1"); return `/admin/services?${p}`; };
export async function saveServiceAction(id: string | null, data: unknown, back = "") {
  const u = await requireStaff("services");
  const r = await saveService(await getDb(), id, data, u.id);
  if (!r.ok) return { errors: r.errors };
  changed();
  redirect(servicesAt(back, "saved"));
}
export async function setServiceActiveAction(id: string, active: boolean): Promise<{ error?: string }> {
  const u = await requireStaff("services");
  const r = await setServiceActive(await getDb(), String(id), active === true, u.id);
  if (!r.ok) return { error: Object.values(r.errors)[0] };
  changed();
  return {};
}
export async function deleteServiceAction(id: string, back = ""): Promise<{ error?: string }> {
  const u = await requireStaff("services");
  const r = await deleteService(await getDb(), String(id), u.id);
  if (!r.ok) return { error: Object.values(r.errors)[0] };
  changed();
  redirect(servicesAt(back, "deleted"));
}
export async function blockAction(f: FormData) {
  const u = await requireStaff("customers");
  await O.setBlocked(await getDb(), str(f, "id"), str(f, "blocked") === "1", u.id);
  changed();
}

// Paying by UPI scanner
export async function claimPaidAction(id: string) {
  const u = await requireCustomer();
  const db = await getDb(), r = await Pay.claimPaid(db, u.id, String(id)), c = r.ok ? r.claim : null;
  changed();
  // Sent after the reply, so a slow or failed email never holds up the customer. The bell in the app has the same news.
  if (c && await A.allow(db, `paid-mail:${u.id}`, 20, 1440)) after(async () => {
    const s = await getSettings(db);
    await sendMail(s.email, paidMail(s.businessName, c, `${site()}/admin/orders/${c.orderId}`), s, c.email).catch((e) => console.error("Payment email failed", e));
  });
}
export async function markPaidAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("wallet"), note = str(f, "note");
  return done(await Pay.markPaid(await getDb(), u.id, str(f, "orderId"), Number(str(f, "paise")), note), "Payment recorded. The invoice is ready.", { note });
}
export async function notReceivedAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("wallet");
  return done(await Pay.notReceived(await getDb(), u.id, str(f, "orderId")), "The customer has been asked to check their payment.");
}
export async function markRefundedAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("wallet"), note = str(f, "note");
  return done(await Pay.markRefunded(await getDb(), u.id, str(f, "orderId"), Number(str(f, "paise")), note), "Refund recorded.", { note });
}
export async function quoteAnswerAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer(), accept = str(f, "answer") === "accept";
  const id = str(f, "orderId"), r = await Qt.answerQuote(await getDb(), u.id, id, str(f, "quoteId"), accept);
  changed();
  if (!r.ok) return { errors: r.errors };
  redirect(`/orders/${id}?saved=${accept ? "accepted" : "declined"}`);
}
export async function cancelAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer(), id = str(f, "orderId");
  const r = await Qt.cancelOrder(await getDb(), { by: "customer", userId: u.id }, { orderId: id, reason: str(f, "reason") });
  changed();
  if (!r.ok) return { errors: r.errors };
  redirect(`/orders/${id}`);
}
export async function adminCancelAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("refunds"), id = str(f, "orderId");
  const values = { reason: str(f, "reason"), refund: str(f, "refund") };
  const r = await Qt.cancelOrder(await getDb(), { by: "shop", userId: u.id }, { orderId: id, ...values });
  changed();
  if (!r.ok) return { errors: r.errors, values };
  redirect(`/admin/orders/${id}`);
}
export async function deleteOrderAction(id: string): Promise<{ error?: string }> {
  const u = await requireOwner(), db = await getDb();
  const r = await O.deleteCancelled(db, u.id, String(id));
  if (!r.ok) return { error: Object.values(r.errors)[0] };
  changed();
  after(() => purgeFiles(db, remove).catch((e) => console.error("Deleting files", e))); // the nightly task tries again
  redirect("/admin/orders?status=cancelled");
}
export async function sendQuoteAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("quotes");
  const values = { price: str(f, "price"), note: str(f, "note"), validUntil: str(f, "validUntil") };
  const r = await Qt.sendQuote(await getDb(), u.id, { orderId: str(f, "orderId"), ...values });
  if (!r.ok) return { errors: r.errors, values };
  changed();
  return { message: `Quote of ${rupees(parseRupees(values.price)!)} sent. The customer can see it now.`, values };
}
const ids = (f: FormData): string[] => { try { const p = z.array(z.uuid()).max(10).safeParse(JSON.parse(str(f, "files") || "[]")); return p.success ? p.data : []; } catch { return []; } };
const done = (r: A.Result, message: string, values?: Record<string, string>): FormState => { changed(); return r.ok ? { message } : { errors: r.errors, values }; };

export async function acceptTermsAction() {
  const u = await currentUser();
  if (!u) redirect("/login");
  await (await getDb()).query("update users set terms_version=$2, terms_accepted_at=now() where id=$1", [u.id, TERMS_VERSION]);
  redirect("/dashboard");
}

// Work on orders
export async function advanceAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("orders");
  return done(await X.advance(await getDb(), u.id, str(f, "orderId"), str(f, "to")), "Status updated.");
}
export async function openedAction(orderId: string) {
  const u = await requireStaff("orders");
  if (await X.markOpened(await getDb(), u.id, String(orderId))) revalidatePath(`/admin/orders/${orderId}`);
}
export async function planAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("orders"), values = { assigned: str(f, "assigned"), expected: str(f, "expected") };
  return done(await X.setPlan(await getDb(), u.id, str(f, "orderId"), values.assigned, values.expected), "Saved.", values);
}
export async function designAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("orders"), note = str(f, "note");
  return done(await X.sendDesign(await getDb(), u.id, str(f, "orderId"), ids(f), note), "Design sent to the customer.", { note });
}
export async function resultAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("orders");
  return done(await X.addResults(await getDb(), u.id, str(f, "orderId"), ids(f)), "Files added. The customer can download them.");
}
export async function deliveryPriceAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("quotes"), amount = str(f, "amount");
  return done(await X.priceDelivery(await getDb(), u.id, str(f, "orderId"), amount), "Delivery charge saved.", { amount });
}
export async function shopMessageAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("orders"), body = str(f, "body"), internal = str(f, "who") !== "customer";
  return done(await X.messageOrder(await getDb(), u, str(f, "orderId"), body, internal, ids(f)), internal ? "Private note saved." : "Message sent.", { body, who: str(f, "who") });
}
export async function customerMessageAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer(), body = str(f, "body");
  return done(await X.messageOrder(await getDb(), u, str(f, "orderId"), body, false, ids(f)), "Message sent.", { body });
}
export async function designAnswerAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer(), approve = str(f, "answer") === "approve", feedback = str(f, "feedback");
  return done(await X.answerDesign(await getDb(), u.id, str(f, "orderId"), str(f, "designId"), approve, feedback), approve ? "Design approved. Work can start." : "Thank you. We will send a new version.", { feedback });
}
export async function deliveryAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer(), values = { choice: str(f, "choice"), address: str(f, "address") };
  return done(await X.chooseDelivery(await getDb(), u.id, str(f, "orderId"), values.choice, values.address), values.choice === "collection" ? "You will collect this order." : "Saved. We will confirm the delivery charge.", values);
}

// Support
export async function openTicketAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer(), values = { subject: str(f, "subject"), body: str(f, "body") };
  const r = await X.openTicket(await getDb(), u, values.subject, values.body, ids(f));
  if (!r.ok) return { errors: r.errors, values };
  changed();
  redirect(`/support/${r.id}`);
}
export async function replyTicketAction(_: FormState, f: FormData): Promise<FormState> {
  const me = await currentUser(), u = me?.role === "customer" ? await requireCustomer() : await requireStaff("support"), body = str(f, "body");
  return done(await X.replyTicket(await getDb(), u, str(f, "ticketId"), body, str(f, "who") === "staff", ids(f)), "Reply saved.", { body, who: str(f, "who") });
}
export async function closeTicketAction(f: FormData) {
  const me = await currentUser(), u = me?.role === "customer" ? await requireCustomer() : await requireStaff("support");
  await X.closeTicket(await getDb(), u, str(f, "ticketId"));
  changed();
}

// Staff and settings: owner only
/** Waits for the email, so the owner knows at once when it could not be sent. */
async function sendInvite(id: string): Promise<FormState> {
  const db = await getDb(), i = await A.startInvite(db, id);
  if (!i) return { errors: { form: "This person cannot get a link. Check that they are not blocked." } };
  try { await sendMail(i.email, inviteMail(i.name, `${site()}/set-password?token=${i.token}`, true), await getSettings(db)); }
  catch (e) { console.error("Staff email failed", e); return { errors: { form: `The email to ${i.email} could not be sent. Check the email settings, then open ${i.name} in the staff list and send the link again.` } }; }
  return { message: `We sent an email to ${i.email}. ${i.name} sets their own password from the link in it, then signs in. The link works for one day.` };
}
export async function staffLinkAction(_: FormState, f: FormData): Promise<FormState> {
  await requireOwner();
  return sendInvite(str(f, "id"));
}
export async function addStaffAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireOwner(), values = { name: str(f, "name"), email: str(f, "email"), mobile: str(f, "mobile") };
  const r = await S.addStaff(await getDb(), u.id, { ...values, permissions: f.getAll("permission").map(String) }, false);
  if (!r.ok) return { errors: r.errors, values };
  const sent = await sendInvite(r.userId);
  changed();
  return sent.errors ? { errors: { form: `${values.name.trim()} was added. ${sent.errors.form}` } } : sent;
}
export async function staffAccessAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireOwner();
  return done(await S.updateStaff(await getDb(), u.id, str(f, "id"), { permissions: f.getAll("permission").map(String) }), "Access saved.");
}
export async function staffChangeAction(f: FormData) {
  const u = await requireOwner(), what = str(f, "what");
  await S.updateStaff(await getDb(), u.id, str(f, "id"), { blocked: what === "block" });
  changed();
}
export async function settingsAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireOwner(), values = Object.fromEntries([...f.entries()].filter((e): e is [string, string] => typeof e[1] === "string"));
  const r = await saveSettings(await getDb(), u.id, values);
  changed();
  return r.ok ? { message: "Settings saved.", values } : { errors: r.errors, values };
}
export async function dailyAction(): Promise<FormState> {
  await requireOwner();
  const r = await runDaily();
  revalidatePath("/admin", "layout");
  return r.errors.length ? { errors: { form: r.errors.join(" ") } } : { message: `Done. Old files deleted: ${r.files}.` };
}
