import { z } from "zod";
import type { Db, Q } from "./db.ts";
import { fail, type Result } from "./auth.ts";
import { attach } from "./attach.ts";
import { addEvent, log, orderLink, queueEmail } from "./events.ts";
import { issueInvoice } from "./invoices.ts";
import { tellPerson, tellSupport, tellWorker } from "./notices.ts";
import { rupees } from "./pricing.ts";
import { getSettings } from "./settings.ts";
import { STATUSES, type FileRow, type Order, type Status, type User } from "./types.ts";
import { balance, parseRupees, post } from "./wallet.ts";

const isId = (s: string) => z.uuid().safeParse(s).success;
export const lockOrder = async (q: Q, id: string) => isId(id) ? (await q.query<Order>("select * from orders where id=$1 for update", [id]))[0] ?? null : null;
const GONE = "This order could not be found.";
export const DAILY_MESSAGES = 5;
/** Customers only. Locks the customer's row so two messages sent together are counted one after the other. */
async function overLimit(q: Q, u: User) {
  if (u.role !== "customer") return false;
  await q.query("select 1 from users where id=$1 for update", [u.id]);
  const [c] = await q.query("select count(*)::int n from messages where user_id=$1 and created_at > now() - interval '1 day'", [u.id]);
  return c.n >= DAILY_MESSAGES;
}
const LIMIT = `You can send ${DAILY_MESSAGES} messages a day. Please try again tomorrow, or call or WhatsApp the shop.`;
const ko = (o: Order) => `KE-${o.number}`;

/** Leaving design approval is the customer's decision, so staff have no step for it. */
export const NEXT: Partial<Record<Status, Status>> = { received: "in_progress", in_progress: "ready", ready: "completed" };
export async function advance(db: Db, by: string, orderId: string, to: string): Promise<Result> {
  return db.tx(async (q) => {
    const o = await lockOrder(q, orderId);
    if (!o) return fail("form", GONE);
    if (o.status === to) return { ok: true as const };
    if (!to || NEXT[o.status] !== to) return fail("form", `An order that is “${STATUSES[o.status]}” cannot move to that status.`);
    if (o.payment_status === "unpaid") return fail("form", "This order has not been paid, so work cannot start.");
    if (to === "completed" && (o.delivery_state === "requested" || o.delivery_state === "priced")) return fail("form", "Confirm the delivery charge with the customer first.");
    await q.query("update orders set status=$2, updated_at=now() where id=$1", [o.id, to]);
    await addEvent(q, o.id, to, by);
    await log(q, by, `Moved to ${STATUSES[to as Status]}`, ko(o));
    if (to === "ready") await queueEmail(q, `ready:${o.id}`, o.user_id, `Your order ${ko(o)} is ready`, `${o.service_name} is ready${o.delivery_state === "collection" ? " to collect from our shop" : ""}.\n${orderLink(o.id)}`);
    if (to === "completed") await scheduleFileDeletion(q, o.id);
    return { ok: true as const };
  });
}
/** Identity documents go sooner than print files. */
export async function scheduleFileDeletion(q: Q, orderId: string) {
  const s = await getSettings(q);
  await q.query(`update files set delete_after=now() + make_interval(days => case when doc_key is null then $2::int else $3::int end)
    where status='ready' and (order_id=$1 or message_id in (select id from messages where order_id=$1))`, [orderId, s.keepFilesDays, s.keepIdentityDays]);
}
export async function setPlan(db: Db, by: string, orderId: string, assignedTo: string, expected: string): Promise<Result> {
  if (expected && !z.iso.date().safeParse(expected).success) return fail("expected", "Choose a date.");
  if (assignedTo && !isId(assignedTo)) return fail("assigned", "Choose a person.");
  return db.tx(async (q) => {
    const o = await lockOrder(q, orderId);
    if (!o || o.status === "draft") return fail("form", GONE);
    const [w] = assignedTo ? await q.query("select name from users where id=$1 and (id=$2::uuid or (status='active' and (role='owner' or (role='staff' and permissions ? 'orders'))))", [assignedTo, o.assigned_to]) : [{ name: "nobody" }];
    if (!w) return fail("assigned", "Choose a person.");
    await q.query("update orders set assigned_to=$2, expected_date=$3::text::date, updated_at=now() where id=$1", [o.id, assignedTo || null, expected || null]);
    if ((assignedTo || null) !== o.assigned_to) {
      const [was] = await q.query("select name from users where id=$1", [o.assigned_to]);
      await log(q, by, "Handed over order", ko(o), `From: ${was?.name ?? "nobody"}. To: ${w.name}`);
      if (assignedTo && assignedTo !== by) {
        const [from] = await q.query("select name from users where id=$1", [by]);
        await tellPerson(q, assignedTo, o, `${ko(o)} was given to you`, `${o.service_name}, from ${from?.name ?? "the shop"}`);
      }
    }
    await log(q, by, "Planned order", ko(o), `For: ${w.name}. Expected: ${expected || "not set"}`);
    return { ok: true as const };
  });
}

export type Design = { id: string; version: number; file_id: string; file_name: string; file_status: string; note: string; status: "sent" | "approved" | "changes" | "replaced"; feedback: string; created_at: Date; decided_at: Date | null };
export async function sendDesign(db: Db, by: string, orderId: string, fileIds: string[], rawNote: string): Promise<Result> {
  const note = rawNote.trim();
  if (fileIds.length !== 1) return fail("files", "Add one design file.");
  if (note.length > 1000) return fail("note", "Keep the note under 1,000 characters.");
  return db.tx(async (q) => {
    const o = await lockOrder(q, orderId);
    if (!o) return fail("form", GONE);
    if (o.status !== "received" && o.status !== "design_approval") return fail("form", "A design can only be sent before work starts.");
    if (o.payment_status === "unpaid") return fail("form", "This order has not been paid, so work cannot start.");
    if (!(await attach(q, by, fileIds, { orderId: o.id, kind: "design" }))) return fail("files", "Upload the file again.");
    await q.query("update designs set status='replaced', decided_at=now() where order_id=$1 and status='sent'", [o.id]);
    const [d] = await q.query("insert into designs(order_id,version,file_id,note,created_by) select $1, coalesce(max(version),0)+1, $2::uuid, $3, $4::uuid from designs where order_id=$1 returning id, version", [o.id, fileIds[0], note, by]);
    await q.query("update orders set status='design_approval', updated_at=now() where id=$1", [o.id]);
    await addEvent(q, o.id, "design_approval", by, `Design version ${d.version} sent`);
    await log(q, by, `Sent design version ${d.version}`, ko(o));
    await queueEmail(q, `design:${d.id}`, o.user_id, `Please check the design for ${ko(o)}`, `Design version ${d.version} for ${o.service_name} is waiting for your approval.\n${orderLink(o.id)}`);
    return { ok: true as const };
  });
}
export async function answerDesign(db: Db, userId: string, orderId: string, designId: string, approve: boolean, rawFeedback: string): Promise<Result> {
  const feedback = rawFeedback.trim();
  if (!approve && feedback.length < 3) return fail("feedback", "Tell us what to change.");
  if (feedback.length > 1000) return fail("feedback", "Keep this under 1,000 characters.");
  return db.tx(async (q) => {
    const o = await lockOrder(q, orderId);
    if (!o || o.user_id !== userId || !isId(designId)) return fail("form", GONE);
    const [d] = await q.query<Design>("select * from designs where id=$1 and order_id=$2", [designId, o.id]);
    if (approve && d?.status === "approved") return { ok: true as const };
    if (o.status !== "design_approval" || d?.status !== "sent") return fail("form", "There is a newer design. Please check that one.");
    await q.query("update designs set status=$2, feedback=$3, decided_at=now() where id=$1", [d.id, approve ? "approved" : "changes", feedback]);
    if (approve) await q.query("update orders set status='in_progress', updated_at=now() where id=$1", [o.id]);
    await addEvent(q, o.id, approve ? "in_progress" : "design_approval", userId, approve ? `Design version ${d.version} approved` : `Changes requested to version ${d.version}`);
    await tellWorker(q, o, approve ? `Design approved: ${ko(o)}` : `Changes wanted: ${ko(o)}`, approve ? `${o.service_name}. Work can start.` : feedback);
    return { ok: true as const };
  });
}
export async function addResults(db: Db, by: string, orderId: string, fileIds: string[]): Promise<Result> {
  if (!fileIds.length) return fail("files", "Add at least one file.");
  return db.tx(async (q) => {
    const o = await lockOrder(q, orderId);
    if (!o || ["draft", "cancelled", "quote_requested", "quote_sent"].includes(o.status)) return fail("form", "Files cannot be added to this order now.");
    if (!(await attach(q, by, fileIds, { orderId: o.id, kind: "result" }))) return fail("files", "Upload the files again.");
    if (o.status === "completed") await scheduleFileDeletion(q, o.id);
    await log(q, by, "Added finished files", ko(o), `${fileIds.length} file(s)`);
    return { ok: true as const };
  });
}

export async function chooseDelivery(db: Db, userId: string, orderId: string, choice: string, rawAddress: string): Promise<Result> {
  const address = rawAddress.trim();
  if (choice !== "collection" && (address.length < 10 || address.length > 500)) return fail("address", "Enter the full address with a landmark and PIN code.");
  return db.tx(async (q) => {
    const o = await lockOrder(q, orderId);
    if (!o || o.user_id !== userId) return fail("form", GONE);
    if (!["quote_requested", "quote_sent", "received", "design_approval", "in_progress", "ready"].includes(o.status)) return fail("form", "Delivery can no longer be changed for this order.");
    if (o.delivery_state === "confirmed") return fail("form", "Delivery is already confirmed. Please message us to change it.");
    await q.query("update orders set delivery_state=$2, delivery_address=$3, delivery_paise=null, updated_at=now() where id=$1", [o.id, choice === "collection" ? "collection" : "requested", choice === "collection" ? "" : address]);
    return { ok: true as const };
  });
}
export async function priceDelivery(db: Db, by: string, orderId: string, amount: string): Promise<Result> {
  const p = parseRupees(amount);
  if (p === null || p > 10_000_000) return fail("amount", "Enter the charge, or 0 for free delivery.");
  return db.tx(async (q) => {
    const o = await lockOrder(q, orderId);
    if (!o || (o.delivery_state !== "requested" && o.delivery_state !== "priced")) return fail("form", "This order is not waiting for a delivery charge.");
    if (["completed", "cancelled"].includes(o.status)) return fail("form", "This order is finished.");
    await q.query("update orders set delivery_state=$2, delivery_paise=$3::int, updated_at=now() where id=$1", [o.id, p ? "priced" : "confirmed", p]);
    await log(q, by, "Set delivery charge", ko(o), rupees(p));
    return { ok: true as const };
  });
}
export async function confirmDelivery(db: Db, userId: string, orderId: string, seen: number): Promise<Result | { ok: false; errors: Record<string, string>; shortPaise: number }> {
  return db.tx(async (q) => {
    const o = await lockOrder(q, orderId);
    if (!o || o.user_id !== userId) return fail("form", GONE);
    if (o.delivery_state === "confirmed") return { ok: true as const };
    if (o.delivery_state !== "priced" || o.delivery_paise !== seen || o.payment_status === "unpaid" || ["completed", "cancelled"].includes(o.status)) return fail("form", o.payment_status === "unpaid" ? "Accept the quote first, then confirm delivery." : "The delivery charge has changed. Please check it again.");
    if ((await post(q, userId, "delivery_charge", -seen, { orderId: o.id })) === null) return { ...fail("form", "Your wallet balance is too low."), shortPaise: seen - (await balance(q, userId)) };
    await q.query("update orders set delivery_state='confirmed', delivery_paid_paise=$2::int, updated_at=now() where id=$1", [o.id, seen]);
    await issueInvoice(q, o.id, "delivery_charge");
    return { ok: true as const };
  });
}

export type Message = { id: string; body: string; internal: boolean; created_at: Date; name: string; from_shop: boolean; files: (FileRow & { status: string })[] };
const MSG = `select m.id,m.body,m.internal,m.created_at,u.name,u.role<>'customer' from_shop,
  coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'mime',f.mime,'size',f.size,'status',f.status) order by f.created_at) from files f where f.message_id=m.id),'[]') files
  from messages m join users u on u.id=m.user_id`;
export async function orderExtras(db: Db, orderId: string, shop: boolean) {
  const events = await db.query<{ status: Status; note: string; created_at: Date; name: string | null }>("select e.status,e.note,e.created_at,u.name from order_events e left join users u on u.id=e.created_by where order_id=$1 order by e.id", [orderId]);
  const designs = await db.query<Design>("select d.*, f.name file_name, f.status file_status from designs d join files f on f.id=d.file_id where d.order_id=$1 order by version desc", [orderId]);
  const messages = await db.query<Message>(`${MSG} where m.order_id=$1 and ($2::boolean or not m.internal) order by m.created_at, m.id`, [orderId, shop]);
  const results = await db.query<FileRow>("select id,name,mime,size from files where order_id=$1 and kind='result' and status='ready' order by created_at", [orderId]);
  return { events, designs, messages, results };
}
const body = z.string().trim().min(1, "Write a message.").max(3000, "Keep messages under 3,000 characters.");
export async function messageOrder(db: Db, u: User, orderId: string, text: string, internal: boolean, fileIds: string[]): Promise<Result> {
  const b = body.safeParse(text);
  if (!b.success) return fail("body", b.error.issues[0].message);
  return db.tx(async (q) => {
    const o = await lockOrder(q, orderId), customer = u.role === "customer";
    if (!o || o.status === "draft" || (customer && o.user_id !== u.id)) return fail("form", GONE);
    if (await overLimit(q, u)) return fail("form", LIMIT);
    const [m] = await q.query("insert into messages(order_id,user_id,body,internal) values ($1,$2,$3,$4) returning id", [o.id, u.id, b.data, internal && !customer]);
    if (!(await attach(q, u.id, fileIds, { messageId: m.id, kind: "message" }))) throw new Error("A message file was not ready.");
    if (["completed", "cancelled"].includes(o.status)) await scheduleFileDeletion(q, o.id);
    if (customer) await tellWorker(q, o, `Message about ${ko(o)}`, `${u.name}: ${b.data}`);
    return { ok: true as const };
  });
}

export type Ticket = { id: string; number: number; user_id: string; subject: string; status: "open" | "answered" | "closed"; created_at: Date; updated_at: Date; customer: string; customer_mobile: string };
export async function openTicket(db: Db, u: User, subject: string, text: string, fileIds: string[]): Promise<Result<{ id: string }>> {
  const b = body.safeParse(text), s = subject.trim();
  if (s.length < 3 || s.length > 120) return fail("subject", "Enter a subject of 3 to 120 characters.");
  if (!b.success) return fail("body", b.error.issues[0].message);
  return db.tx(async (q) => {
    const [c] = await q.query("select count(*)::int n from tickets where user_id=$1 and created_at>now()-interval '1 day'", [u.id]);
    if (c.n >= 20) return fail("form", "You have opened many tickets today. Please reply on one of them.");
    if (await overLimit(q, u)) return fail("form", LIMIT);
    const [t] = await q.query("insert into tickets(user_id,subject) values ($1,$2) returning id, number", [u.id, s]);
    const [m] = await q.query("insert into messages(ticket_id,user_id,body) values ($1,$2,$3) returning id", [t.id, u.id, b.data]);
    if (!(await attach(q, u.id, fileIds, { messageId: m.id, kind: "message" }))) throw new Error("A ticket file was not ready.");
    await tellSupport(q, t.id, `New support ticket T-${t.number}`, `${u.name}: ${s}`);
    return { ok: true as const, id: t.id as string };
  });
}
/** A customer's reply reopens the ticket; a reply from the shop marks it answered. */
export async function replyTicket(db: Db, u: User, id: string, text: string, internal: boolean, fileIds: string[]): Promise<Result> {
  const b = body.safeParse(text), customer = u.role === "customer";
  if (!b.success) return fail("body", b.error.issues[0].message);
  return db.tx(async (q) => {
    const [t] = isId(id) ? await q.query<Ticket>("select * from tickets where id=$1 and ($2::uuid is null or user_id=$2::uuid) for update", [id, customer ? u.id : null]) : [];
    if (!t) return fail("form", "This ticket could not be found.");
    if (await overLimit(q, u)) return fail("form", LIMIT);
    const note = internal && !customer;
    const [m] = await q.query("insert into messages(ticket_id,user_id,body,internal) values ($1,$2,$3,$4) returning id", [t.id, u.id, b.data, note]);
    if (!(await attach(q, u.id, fileIds, { messageId: m.id, kind: "message" }))) throw new Error("A ticket file was not ready.");
    if (!note) {
      await q.query("update tickets set status=$2, updated_at=now() where id=$1", [t.id, customer ? "open" : "answered"]);
      await q.query("update files set delete_after=null where message_id in (select id from messages where ticket_id=$1)", [t.id]);
    }
    if (customer) await tellSupport(q, t.id, `Reply on support ticket T-${t.number}`, `${u.name}: ${b.data}`);
    return { ok: true as const };
  });
}
export async function closeTicket(db: Db, u: User, id: string) {
  if (!isId(id)) return;
  await db.tx(async (q) => {
    const [t] = await q.query("update tickets set status='closed', updated_at=now() where id=$1 and ($2::uuid is null or user_id=$2::uuid) returning id", [id, u.role === "customer" ? u.id : null]);
    if (t) await q.query("update files set delete_after=now() + make_interval(days => $2::int) where status='ready' and message_id in (select id from messages where ticket_id=$1)", [id, (await getSettings(q)).keepFilesDays]);
  });
}
export async function listTickets(db: Db, userId: string | null, status?: string, page = 1) {
  page = Math.max(1, Math.min(10000, Math.floor(page || 1)));
  const w = "($1::uuid is null or t.user_id=$1::uuid) and ($2::text is null or t.status=$2)", p = [userId, ["open", "answered", "closed"].includes(status ?? "") ? status : null];
  const rows = await db.query<Ticket>(`select t.*, u.name customer, u.mobile customer_mobile from tickets t join users u on u.id=t.user_id where ${w} order by (t.status='open') desc, t.updated_at desc limit 25 offset ${(page - 1) * 25}`, p);
  const [c] = await db.query(`select count(*)::int n from tickets t where ${w}`, p);
  return { rows, page, pages: Math.max(1, Math.ceil(c.n / 25)) };
}
export async function getTicket(db: Db, id: string, userId: string | null) {
  if (!isId(id)) return null;
  const [t] = await db.query<Ticket>("select t.*, u.name customer, u.mobile customer_mobile from tickets t join users u on u.id=t.user_id where t.id=$1 and ($2::uuid is null or t.user_id=$2::uuid)", [id, userId]);
  if (!t) return null;
  return { ...t, messages: await db.query<Message>(`${MSG} where m.ticket_id=$1 and ($2::boolean or not m.internal) order by m.created_at, m.id`, [id, userId === null]) };
}
