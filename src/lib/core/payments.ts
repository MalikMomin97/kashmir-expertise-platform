import { z } from "zod";
import type { Db, Q } from "./db.ts";
import { fail, type Result } from "./auth.ts";
import { addEvent, log } from "./events.ts";
import { issueInvoice } from "./invoices.ts";
import { tellPayments, tellPerson } from "./notices.ts";
import { rupees } from "./pricing.ts";
import type { Order } from "./types.ts";

/** Customers pay by UPI, straight to the shop's bank. Nothing here moves money: staff record what they have seen arrive or sent back. */
export const ENTRY_TYPES = { charge: "Order payment", delivery_charge: "Delivery payment", refund: "Refund" } as const;
export type EntryType = keyof typeof ENTRY_TYPES;

/** What the customer has to pay now. Delivery is priced only after the order is paid, so there is never more than one thing to pay. */
export function amountDue(o: Pick<Order, "status" | "payment_status" | "price_paise" | "delivery_state" | "delivery_paise">): { type: "charge" | "delivery_charge"; paise: number } | null {
  if (o.status === "received" && o.payment_status === "unpaid" && o.price_paise) return { type: "charge", paise: o.price_paise };
  if (o.delivery_state === "priced" && o.delivery_paise && o.payment_status !== "unpaid" && !["completed", "cancelled"].includes(o.status)) return { type: "delivery_charge", paise: o.delivery_paise };
  return null;
}
/** The same rule for lists. `o` is the orders table. */
export const DUE = "(o.status='received' and o.payment_status='unpaid' and o.price_paise>0 or o.delivery_state='priced' and o.payment_status<>'unpaid' and o.status not in ('completed','cancelled'))";

const GONE = "This order could not be found.";
const lock = async (q: Q, id: string) => z.uuid().safeParse(id).success ? (await q.query<Order>("select * from orders where id=$1 and deleted_at is null for update", [id]))[0] ?? null : null;
const note = z.string().trim().max(100, "Keep this under 100 characters.");
const record = (q: Q, o: Order, type: EntryType, paise: number, by: string, reason: string) =>
  q.query(`insert into wallet_entries(user_id,type,amount_paise,balance_after,order_id,reason,created_by,method)
    select id,$2,$3::int,wallet_paise,$4,$5,$6,'upi' from users where id=$1`, [o.user_id, type, paise, o.id, reason, by]);

export type Claim = { orderId: string; number: number; service: string; paise: number; delivery: boolean; name: string; mobile: string; email: string };
/** The customer says they have paid. Alerts the people who check payments, once: `claim` is null when they had already said so. */
export async function claimPaid(db: Db, userId: string, orderId: string): Promise<Result<{ claim: Claim | null }>> {
  return db.tx(async (q) => {
    const o = await lock(q, orderId), due = o && amountDue(o);
    if (!o || o.user_id !== userId) return fail("form", GONE);
    if (!due || o.paid_claim_at) return { ok: true as const, claim: null };
    await q.query("update orders set paid_claim_at=now(), updated_at=now() where id=$1", [o.id]);
    const [u] = await q.query("select name,mobile,email from users where id=$1", [userId]);
    await tellPayments(q, o, `Check payment: KE-${o.number}`, `${u.name} says they paid ${rupees(due.paise)}. Check your UPI app.`);
    return { ok: true as const, claim: { orderId: o.id, number: o.number, service: o.service_name, paise: due.paise, delivery: due.type === "delivery_charge", name: u.name, mobile: u.mobile, email: u.email } };
  });
}
/** `expected` is the amount staff saw on the page, so a changed amount is never confirmed by mistake. */
export async function markPaid(db: Db, by: string, orderId: string, expected: number, rawNote: string): Promise<Result> {
  const n = note.safeParse(rawNote);
  if (!n.success) return fail("note", n.error.issues[0].message);
  return db.tx(async (q) => {
    const o = await lock(q, orderId), due = o && amountDue(o);
    if (!o) return fail("form", GONE);
    if (!due) return o.payment_status === "paid" ? { ok: true as const } : fail("form", "There is nothing to pay on this order.");
    if (due.paise !== expected) return fail("form", "The amount has changed. Please check it again.");
    await record(q, o, due.type, -due.paise, by, n.data);
    await q.query(due.type === "charge" ? "update orders set payment_status='paid', paid_claim_at=null, updated_at=now() where id=$1"
      : "update orders set delivery_state='confirmed', delivery_paid_paise=delivery_paise, paid_claim_at=null, updated_at=now() where id=$1", [o.id]);
    await issueInvoice(q, o.id, due.type);
    await addEvent(q, o.id, o.status, by, `${due.type === "charge" ? "Payment" : "Delivery payment"} of ${rupees(due.paise)} received`);
    await log(q, by, "Marked as paid", `KE-${o.number}`, `${rupees(due.paise)}${n.data ? `. ${n.data}` : ""}`);
    if (o.assigned_to && o.assigned_to !== by) await tellPerson(q, o.assigned_to, o, `Paid: KE-${o.number}`, `${o.service_name}, ${rupees(due.paise)}.`);
    return { ok: true as const };
  });
}
/** The money did not arrive: the scanner is shown again, with a message that says why. */
export async function notReceived(db: Db, by: string, orderId: string): Promise<Result> {
  return db.tx(async (q) => {
    const o = await lock(q, orderId), due = o && amountDue(o);
    if (!o) return fail("form", GONE);
    if (!due || !o.paid_claim_at) return { ok: true as const };
    await q.query("update orders set paid_claim_at=null, updated_at=now() where id=$1", [o.id]);
    await q.query("insert into messages(order_id,user_id,body,internal) values ($1,$2,$3,false)", [o.id, by, `We could not find your payment of ${rupees(due.paise)}. Please check it in your UPI app and send us the payment screenshot on WhatsApp.`]);
    await log(q, by, "Payment not found", `KE-${o.number}`, rupees(due.paise));
    return { ok: true as const };
  });
}
/** Cancelling only says how much to return. This records that it has been sent. */
export async function markRefunded(db: Db, by: string, orderId: string, expected: number, rawNote: string): Promise<Result> {
  const n = note.safeParse(rawNote);
  if (!n.success) return fail("note", n.error.issues[0].message);
  return db.tx(async (q) => {
    const o = await lock(q, orderId);
    if (!o) return fail("form", GONE);
    if (!o.refund_due_paise) return o.refunded_paise ? { ok: true as const } : fail("form", "There is no refund to send for this order.");
    if (o.refund_due_paise !== expected) return fail("form", "The amount has changed. Please check it again.");
    await record(q, o, "refund", o.refund_due_paise, by, n.data);
    await q.query(`update orders set refunded_paise=refunded_paise+refund_due_paise, refund_due_paise=0, updated_at=now(),
      payment_status=case when refunded_paise+refund_due_paise=price_paise+delivery_paid_paise then 'refunded' else 'partly_refunded' end where id=$1`, [o.id]);
    await addEvent(q, o.id, "cancelled", by, `${rupees(expected)} returned by UPI`);
    await log(q, by, "Refund sent", `KE-${o.number}`, `${rupees(expected)}${n.data ? `. ${n.data}` : ""}`);
    return { ok: true as const };
  });
}
/** What needs doing about money. With `userId`, what that customer still has to pay. */
export async function moneyToDo(db: Db, userId?: string) {
  const [r] = await db.query(`select count(*) filter (where ${DUE} and o.paid_claim_at is not null)::int checks, count(*) filter (where o.refund_due_paise>0)::int refunds,
    coalesce(sum(case when o.status='received' and o.payment_status='unpaid' then o.price_paise else o.delivery_paise end) filter (where ${DUE} and o.paid_claim_at is null),0)::text due
    from orders o where o.deleted_at is null and ($1::uuid is null or o.user_id=$1::uuid)`, [userId ?? null]);
  return { checks: r.checks as number, refunds: r.refunds as number, duePaise: Number(r.due) };
}

export type Entry = { id: string; user_id: string; type: EntryType; amount_paise: number; order_id: string; order_number: number; order_name: string; reason: string; created_at: Date; customer: string; staff: string | null };
export type LedgerFilter = { userId?: string; type?: string; from?: string; to?: string };
const day = (s: string | undefined) => (s && z.iso.date().safeParse(s).success ? s : null);
/** Dates are whole days in India. Wallet top-ups from before the scanner are left out. */
function ledgerQuery(f: LedgerFilter) {
  return {
    sql: `from wallet_entries e join users u on u.id=e.user_id join orders o on o.id=e.order_id left join users s on s.id=e.created_by
      where e.type in ('charge','delivery_charge','refund') and ($1::uuid is null or e.user_id=$1::uuid) and ($2::text is null or e.type=$2)
      and ($3::text is null or e.created_at >= $3::text::date::timestamp at time zone 'Asia/Kolkata')
      and ($4::text is null or e.created_at < ($4::text::date + 1)::timestamp at time zone 'Asia/Kolkata')`,
    params: [f.userId ?? null, f.type && Object.hasOwn(ENTRY_TYPES, f.type) ? f.type : null, day(f.from), day(f.to)],
  };
}
/** Money the shop received is positive here, money it returned is negative. */
const COLS = "e.id::text id,e.user_id,e.type,-e.amount_paise amount_paise,e.order_id,o.number order_number,o.service_name order_name,e.reason,e.created_at,u.name customer,s.name staff";
export async function ledger(db: Db, f: LedgerFilter, page = 1) {
  const { sql, params } = ledgerQuery(f), size = 25;
  page = Math.max(1, Math.min(10000, Math.floor(page || 1)));
  const rows = await db.query<Entry>(`select ${COLS} ${sql} order by e.id desc limit ${size} offset ${(page - 1) * size}`, params);
  const [c] = await db.query(`select count(*)::int n ${sql}`, params);
  return { rows, total: c.n as number, page, pages: Math.max(1, Math.ceil(c.n / size)) };
}
/** Text someone typed must not run as a formula when the file opens in Excel. */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replaceAll('"', '""')}"`;
export async function ledgerCsv(db: Db, f: LedgerFilter) {
  const { sql, params } = ledgerQuery(f), rows = await db.query<Entry>(`select ${COLS} ${sql} order by e.id desc`, params);
  const ist = (d: Date) => new Date(new Date(d).getTime() + 19800000).toISOString().slice(0, 19).replace("T", " ");
  const lines = rows.map((e) => [cell(ist(e.created_at)), cell(e.customer), cell(ENTRY_TYPES[e.type]), cell(`KE-${e.order_number}`), cell(e.order_name), cell(e.reason), (e.amount_paise / 100).toFixed(2), cell(e.staff ?? "")].join(","));
  return "\ufeff" + [["Date (IST)", "Customer", "Type", "Order", "Service", "Note", "Amount (INR)", "Entered by"].map(cell).join(","), ...lines].join("\r\n") + "\r\n";
}
