"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as A from "@/lib/core/auth";
import * as O from "@/lib/core/orders";
import * as Qt from "@/lib/core/quotes";
import * as W from "@/lib/core/wallet";
import { rupees } from "@/lib/core/pricing";
import { deleteService, saveService, setServiceActive } from "@/lib/core/services";
import { sendMail } from "@/lib/mail";
import { z } from "zod";
import QRCode from "qrcode";
import * as X from "@/lib/core/workflow";
import * as S from "@/lib/core/staff";
import * as T from "@/lib/core/totp";
import * as V from "@/lib/core/visits";
import { log } from "@/lib/core/events";
import { getSettings, saveSettings } from "@/lib/core/settings";
import { TERMS_VERSION } from "@/lib/policies";
import { runDaily } from "@/lib/daily";
import { gateway, paymentMode } from "@/lib/payments";
import { changed, requireStaff, clientIp, getDb, requireCustomer, requireOwner, sessionToken, startSession, stopSession, currentUser } from "@/lib/server";

export type FormState = { errors?: Record<string, string>; message?: string; values?: Record<string, string> };
const str = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const MISMATCH = { errors: { confirm: "The two passwords do not match." } };

export async function loginAction(_: FormState, f: FormData): Promise<FormState> {
  const email = str(f, "email");
  const r = await A.login(await getDb(), email, str(f, "password").slice(0, 200), await clientIp());
  if (!r.ok) return { errors: r.errors, values: { email } };
  await startSession(r.userId, !r.twoStep);
  if (r.twoStep) redirect("/login/verify");
  redirect(r.role === "customer" ? "/dashboard" : "/admin");
}
export async function registerAction(_: FormState, f: FormData): Promise<FormState> {
  const values = { name: str(f, "name"), mobile: str(f, "mobile"), email: str(f, "email"), shop_name: str(f, "shop_name") };
  if (str(f, "password") !== str(f, "confirm")) return { ...MISMATCH, values };
  if (str(f, "terms") !== "on") return { errors: { terms: "Please read and accept these to continue." }, values };
  const db = await getDb();
  if (!(await A.allow(db, `register-ip:${A.sha(await clientIp())}`, 20, 60))) return { errors: { form: "Too many attempts. Please try again in an hour." }, values };
  const r = await A.register(db, { ...values, password: str(f, "password") });
  if (!r.ok) return { errors: r.errors, values };
  await db.query("update users set terms_version=$2, terms_accepted_at=now() where id=$1", [r.userId, TERMS_VERSION]);
  await startSession(r.userId);
  redirect("/dashboard");
}
export async function logoutAction() { await stopSession(); redirect("/login"); }

export async function forgotAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await A.requestReset(await getDb(), str(f, "email").slice(0, 200), await clientIp());
  if (r) {
    const link = `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/reset-password?token=${r.token}`;
    after(() => sendMail(r.email, "Reset your Kashmir Expertise password",
      `Hello ${r.name},\n\nOpen this link within one hour to choose a new password:\n${link}\n\nIf you did not ask for this, you can ignore this email.`)
      .catch((e) => console.error("Password reset email failed", e)));
  }
  return { message: "If that email has an account, a reset link is on its way. It works for one hour." };
}
export async function resetAction(_: FormState, f: FormData): Promise<FormState> {
  if (str(f, "password") !== str(f, "confirm")) return MISMATCH;
  const r = await A.resetPassword(await getDb(), str(f, "token"), str(f, "password"));
  if (!r.ok) return { errors: r.errors };
  await stopSession();
  redirect("/login?reset=1");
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
  if (!r.ok && "shortPaise" in r) redirect(`/orders/${(data as { id: string }).id}?short=1`);
  if (!r.ok) { revalidatePath("/order/[serviceId]", "page"); return { errors: r.errors }; }
  changed();
  redirect(`/orders/${r.id}?saved=${submit ? "submitted" : "draft"}`);
}
export async function deleteDraftAction(f: FormData) {
  const u = await requireCustomer();
  await O.deleteDraft(await getDb(), u.id, str(f, "id"));
  redirect("/orders");
}
export async function saveServiceAction(id: string | null, data: unknown) {
  const u = await requireStaff("services");
  const r = await saveService(await getDb(), id, data, u.id);
  if (!r.ok) return { errors: r.errors };
  changed();
  redirect("/admin/services?saved=1");
}
export async function setServiceActiveAction(id: string, active: boolean): Promise<{ error?: string }> {
  const u = await requireStaff("services");
  const r = await setServiceActive(await getDb(), String(id), active === true, u.id);
  if (!r.ok) return { error: Object.values(r.errors)[0] };
  changed();
  return {};
}
export async function deleteServiceAction(id: string): Promise<{ error?: string }> {
  const u = await requireStaff("services");
  const r = await deleteService(await getDb(), String(id), u.id);
  if (!r.ok) return { error: Object.values(r.errors)[0] };
  changed();
  redirect("/admin/services?deleted=1");
}
export async function blockAction(f: FormData) {
  const u = await requireStaff("customers");
  await O.setBlocked(await getDb(), str(f, "id"), str(f, "blocked") === "1", u.id);
  changed();
}

const ownOrder = (v: string) => (/^[0-9a-f-]{36}$/i.test(v) ? v : "");
export async function topupAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer(), values = { amount: str(f, "amount") }, mode = paymentMode(), db = await getDb();
  if (mode === "off") return { errors: { form: "Adding money online is not available yet." }, values };
  const r = await W.startTopup(db, u.id, values.amount, await getSettings(db), mode);
  if (!r.ok) return { errors: r.errors, values };
  if (mode === "razorpay") try {
    const id = await gateway().createOrder(W.parseRupees(values.amount)!, r.id);
    await db.query("update topups set gateway_order_id=$2 where id=$1", [r.id, id]);
  } catch (e) {
    console.error("Could not start payment", e);
    await db.query("update topups set status='failed', settled_at=now() where id=$1", [r.id]);
    return { errors: { form: "The payment service is not answering. Nothing was charged. Please try again shortly." }, values };
  }
  const order = ownOrder(str(f, "order"));
  redirect(`/wallet/${mode === "test" ? "test-payment" : "pay"}/${r.id}${order ? `?order=${order}` : ""}`);
}
export async function settleTestAction(f: FormData) {
  const u = await requireCustomer();
  if (paymentMode() !== "test") redirect("/wallet");
  const r = await W.settleTopup(await getDb(), str(f, "id"), u.id, str(f, "result") === "paid");
  changed();
  const order = ownOrder(str(f, "order")), status = r.ok ? r.status : "failed";
  redirect(order && status === "paid" ? `/orders/${order}?topup=paid` : `/wallet?topup=${status}`);
}
export async function quoteAnswerAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer(), accept = str(f, "answer") === "accept";
  const id = str(f, "orderId"), r = await Qt.answerQuote(await getDb(), u.id, id, str(f, "quoteId"), accept);
  changed();
  if (!r.ok) return { errors: r.errors, values: "shortPaise" in r ? { short: String(r.shortPaise) } : undefined };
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
export async function sendQuoteAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("quotes");
  const values = { price: str(f, "price"), note: str(f, "note"), validUntil: str(f, "validUntil") };
  const r = await Qt.sendQuote(await getDb(), u.id, { orderId: str(f, "orderId"), ...values });
  if (!r.ok) return { errors: r.errors, values };
  changed();
  return { message: `Quote of ${rupees(W.parseRupees(values.price)!)} sent. The customer can see it now.`, values };
}
export async function adjustAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("wallet");
  const values = { direction: str(f, "direction"), amount: str(f, "amount"), reason: str(f, "reason") };
  const r = await W.adjustWallet(await getDb(), u.id, { userId: str(f, "userId"), requestId: str(f, "requestId"), ...values });
  if (!r.ok) return { errors: r.errors, values };
  changed();
  return { message: "Wallet updated." };
}

const ids = (f: FormData): string[] => { try { const p = z.array(z.uuid()).max(10).safeParse(JSON.parse(str(f, "files") || "[]")); return p.success ? p.data : []; } catch { return []; } };
const done = (r: A.Result, message: string, values?: Record<string, string>): FormState => { changed(); return r.ok ? { message } : { errors: r.errors, values }; };

export async function acceptTermsAction() {
  const u = await currentUser();
  if (!u) redirect("/login");
  await (await getDb()).query("update users set terms_version=$2, terms_accepted_at=now() where id=$1", [u.id, TERMS_VERSION]);
  redirect("/dashboard");
}
export async function verifyAction(_: FormState, f: FormData): Promise<FormState> {
  const t = await sessionToken();
  if (!t) redirect("/login");
  const r = await T.verifyTotp(await getDb(), t, str(f, "code"));
  if (!r.ok) return { errors: r.errors };
  redirect("/");
}
export async function totpSetup() {
  const u = await requireStaff(undefined, true);
  const secret = await T.beginTotp(await getDb(), u.id);
  const label = encodeURIComponent(`Kashmir Expertise:${u.email}`);
  return { secret, qr: await QRCode.toDataURL(`otpauth://totp/${label}?secret=${secret}&issuer=Kashmir%20Expertise`, { margin: 1, width: 220 }) };
}
export async function enableTotpAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff(undefined, true), db = await getDb();
  const r = await T.enableTotp(db, u.id, str(f, "code"), (await sessionToken())!);
  if (r.ok) await log(db, u.id, "Turned on two-step login", u.name);
  return done(r, "Two-step login is on. You will need a code each time you sign in.");
}

// Work on orders
export async function advanceAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("orders");
  return done(await X.advance(await getDb(), u.id, str(f, "orderId"), str(f, "to")), "Status updated.");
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
export async function deliveryPayAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer(), r = await X.confirmDelivery(await getDb(), u.id, str(f, "orderId"), Number(str(f, "paise")));
  if (!r.ok && "shortPaise" in r) return { errors: { form: `Your wallet needs ${rupees(r.shortPaise)} more. Add money from the Wallet page, then come back here.` } };
  return done(r, "Delivery confirmed and paid.");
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
export async function addStaffAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireOwner(), values = { name: str(f, "name"), email: str(f, "email"), mobile: str(f, "mobile") };
  const r = await S.addStaff(await getDb(), u.id, { ...values, permissions: f.getAll("permission").map(String) });
  if (!r.ok) return { errors: r.errors, values };
  changed();
  return { message: `Added. Their first password is ${r.password} and it is shown only once. Give it to them privately and ask them to change it.` };
}
export async function staffAccessAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireOwner();
  return done(await S.updateStaff(await getDb(), u.id, str(f, "id"), { permissions: f.getAll("permission").map(String) }), "Access saved.");
}
export async function staffChangeAction(f: FormData) {
  const u = await requireOwner(), what = str(f, "what");
  await S.updateStaff(await getDb(), u.id, str(f, "id"), what === "two-step" ? { resetTwoStep: true } : { blocked: what === "block" });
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
  return r.errors.length ? { errors: { form: r.errors.join(" ") } } : { message: `Done. Old files deleted: ${r.files}.${r.day ? ` Payments checked for ${r.day}.` : ""}` };
}

// Visits
export async function bookAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireCustomer(), values = { service: str(f, "service"), slot: str(f, "slot") }, r = await V.book(await getDb(), u.id, values.service, values.slot);
  changed();
  return r.ok ? { message: `Booked. Your visit number is V-${r.number}.` } : { errors: r.errors, values };
}
export async function visitAction(f: FormData) {
  const me = await currentUser(), u = me?.role === "customer" ? await requireCustomer() : await requireStaff("bookings");
  await V.setBooking(await getDb(), { id: u.id, shop: u.role !== "customer" }, str(f, "id"), str(f, "status"));
  changed();
}
export async function slotsAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("bookings"), values = Object.fromEntries(["date", "from", "to", "minutes", "capacity"].map((k) => [k, str(f, k)]));
  const r = await V.addSlots(await getDb(), u.id, { date: values.date, from: values.from, to: values.to, minutes: Number(values.minutes), capacity: Number(values.capacity) });
  changed();
  return r.ok ? { message: `${r.added} times added.`, values } : { errors: r.errors, values };
}
export async function slotAction(f: FormData) {
  await requireStaff("bookings");
  await V.changeSlot(await getDb(), str(f, "id"), str(f, "open") === "1", Number(str(f, "capacity")));
  changed();
}
export async function visitServiceAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await requireStaff("services"), values = { description: str(f, "description"), documents: str(f, "documents"), approval: str(f, "approval"), active: str(f, "active") };
  const r = await V.saveVisitService(await getDb(), u.id, str(f, "id"), { ...values, active: values.active === "on" });
  changed();
  return r.ok ? { message: "Saved.", values } : { errors: r.errors, values };
}
