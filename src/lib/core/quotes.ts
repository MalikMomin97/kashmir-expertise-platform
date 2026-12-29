import { z } from "zod";
import type { Db, Q } from "./db.ts";
import { fail, type Result } from "./auth.ts";
import { addEvent, log, orderLink, queueEmail } from "./events.ts";
import { issueInvoice } from "./invoices.ts";
import { tellWorker } from "./notices.ts";
import { MAX_ORDER_PAISE, rupees } from "./pricing.ts";
import type { Order } from "./types.ts";
import { scheduleFileDeletion } from "./workflow.ts";
import { balance, parseRupees, post } from "./wallet.ts";

export type Quote = { id: string; order_id: string; price_paise: number; note: string; expires_at: Date; status: "sent" | "accepted" | "declined" | "expired"; created_at: Date };
const isId = (s: string) => z.uuid().safeParse(s).success;
const lock = async (q: Q, id: string) => isId(id) ? (await q.query<Order>("select * from orders where id=$1 for update", [id]))[0] ?? null : null;
const GONE = "This order could not be found.";

/** Orders are changed before quotes, matching the lock order used everywhere else. */
export async function expireQuotes(db: Db) {
  const due = await db.query("select order_id from quotes where status='sent' and expires_at <= now()");
  for (const { order_id } of due) await db.tx(async (q) => {
    await lock(q, order_id);
    const [x] = await q.query("update quotes set status='expired', decided_at=now() where order_id=$1 and status='sent' and expires_at <= now() returning id", [order_id]);
    if (x) await q.query("update orders set status='quote_requested', updated_at=now() where id=$1 and status='quote_sent'", [order_id]);
    if (x) await addEvent(q, order_id, "quote_requested", null, "Quote expired");
  });
}
export const latestQuote = async (db: Db, orderId: string): Promise<Quote | null> =>
  (await db.query<Quote>("select * from quotes where order_id=$1 order by created_at desc, id limit 1", [orderId]))[0] ?? null;

export async function sendQuote(db: Db, by: string, raw: { orderId: string; price: string; note: string; validUntil: string }): Promise<Result> {
  const price = parseRupees(raw.price), note = raw.note.trim();
  if (!price || price < 100 || price > MAX_ORDER_PAISE) return fail("price", `Enter a price from ₹1 to ${rupees(MAX_ORDER_PAISE)}.`);
  if (note.length > 1000) return fail("note", "Keep the note under 1,000 characters.");
  const end = z.iso.date().safeParse(raw.validUntil).success ? new Date(`${raw.validUntil}T23:59:59+05:30`) : null;
  if (!end || +end <= Date.now()) return fail("validUntil", "Choose today or a later date.");
  if (+end > Date.now() + 91 * 86400000) return fail("validUntil", "Choose a date within 90 days.");
  return db.tx(async (q) => {
    const o = await lock(q, raw.orderId);
    if (!o) return fail("form", GONE);
    if (o.status !== "quote_requested" && o.status !== "quote_sent") return fail("form", "This order is not waiting for a quote.");
    await q.query("update quotes set status='expired', decided_at=now() where order_id=$1 and status='sent'", [o.id]);
    const [x] = await q.query("insert into quotes(order_id,price_paise,note,expires_at,created_by) values ($1,$2::int,$3,$4::text::timestamptz,$5) returning id", [o.id, price, note, end.toISOString(), by]);
    await q.query("update orders set status='quote_sent', updated_at=now() where id=$1", [o.id]);
    await addEvent(q, o.id, "quote_sent", by, `Quote of ${rupees(price)}`);
    await log(q, by, "Sent quote", `KE-${o.number}`, rupees(price));
    await queueEmail(q, `quote:${x.id}`, o.user_id, `Your quote for KE-${o.number}`, `We can do ${o.service_name} for ${rupees(price)}.${note ? `\n${note}` : ""}\nAccept or decline here: ${orderLink(o.id)}`);
    return { ok: true as const };
  });
}

/** `quoteId` ties the answer to the price the customer actually saw. */
export async function answerQuote(db: Db, userId: string, orderId: string, quoteId: string, accept: boolean): Promise<Result | { ok: false; errors: Record<string, string>; shortPaise: number }> {
  await expireQuotes(db);
  return db.tx(async (q) => {
    const o = await lock(q, orderId);
    if (!o || o.user_id !== userId || !isId(quoteId)) return fail("form", GONE);
    const [x] = await q.query<Quote & { expired: boolean }>("select *, expires_at <= now() expired from quotes where id=$1 and order_id=$2", [quoteId, o.id]);
    if (accept && x?.status === "accepted") return { ok: true as const }; // double click
    if (o.status !== "quote_sent" || x?.status !== "sent" || x.expired) return fail("form", "This quote has expired or was replaced. Please check the latest one.");
    if (accept) {
      if ((await post(q, userId, "charge", -x.price_paise, { orderId: o.id })) === null)
        return { ...fail("form", "Your wallet balance is too low."), shortPaise: x.price_paise - (await balance(q, userId)) };
      await q.query("update orders set status='received', price_paise=$2::int, payment_status='paid', updated_at=now() where id=$1", [o.id, x.price_paise]);
      await addEvent(q, o.id, "received", userId, "Quote accepted and paid");
      await issueInvoice(q, o.id, "charge");
    } else {
      await q.query("update orders set status='quote_requested', updated_at=now() where id=$1", [o.id]);
      await addEvent(q, o.id, "quote_requested", userId, "Quote declined");
    }
    await q.query("update quotes set status=$2, decided_at=now() where id=$1", [x.id, accept ? "accepted" : "declined"]);
    await tellWorker(q, o, `Quote ${accept ? "accepted" : "declined"}: KE-${o.number}`, `${o.service_name}, ${rupees(x.price_paise)}`);
    return { ok: true as const };
  });
}

/** Until work starts a cancelled order is refunded in full. After that the owner names the amount. */
export const FULL_REFUND = ["quote_requested", "quote_sent", "received", "design_approval"];
export const OWNER_CANCEL = [...FULL_REFUND, "in_progress", "ready"];
export async function cancelOrder(db: Db, who: { by: "customer" | "shop"; userId: string }, raw: { orderId: string; reason: string; refund?: string }): Promise<Result<{ refunded: number }>> {
  const reason = raw.reason.trim();
  if (reason.length > 300) return fail("reason", "Keep the reason under 300 characters.");
  if (who.by === "shop" && reason.length < 3) return fail("reason", "Enter a reason. The customer will see it.");
  return db.tx(async (q) => {
    const o = await lock(q, raw.orderId);
    if (!o || (who.by === "customer" && o.user_id !== who.userId)) return fail("form", GONE);
    if (o.status === "cancelled") return fail("form", "This order is already cancelled.");
    if (!(who.by === "customer" ? FULL_REFUND : OWNER_CANCEL).includes(o.status)) return fail("form", who.by === "customer" ? "Work has started, so please contact us to cancel." : "This order can no longer be cancelled.");
    const paid = o.payment_status === "unpaid" ? 0 : (o.price_paise ?? 0) + o.delivery_paid_paise - o.refunded_paise;
    let refund = paid;
    if (paid && !FULL_REFUND.includes(o.status)) {
      const r = parseRupees(raw.refund ?? "");
      if (r === null || r > paid) return fail("refund", `Enter a refund from ₹0 to ${rupees(paid)}.`);
      refund = r;
    }
    if (refund && (await post(q, o.user_id, "refund", refund, { orderId: o.id, reason, by: who.by === "shop" ? who.userId : undefined })) === null)
      return fail("form", "The refund would take this wallet over its limit.");
    await q.query("update quotes set status='expired', decided_at=now() where order_id=$1 and status='sent'", [o.id]);
    await q.query(`update orders set status='cancelled', cancelled_at=now(), cancelled_by=$2, cancel_reason=$3, refunded_paise=refunded_paise+$4::int,
      payment_status=case when $4::int=0 then payment_status when refunded_paise+$4::int=price_paise+delivery_paid_paise then 'refunded' else 'partly_refunded' end, updated_at=now() where id=$1`,
      [o.id, who.by, reason, refund]);
    await addEvent(q, o.id, "cancelled", who.userId, refund ? `${rupees(refund)} refunded` : "");
    if (who.by === "shop") await log(q, who.userId, "Cancelled order", `KE-${o.number}`, `Refund: ${rupees(refund)}. ${reason}`);
    if (refund) await queueEmail(q, `refund:${o.id}`, o.user_id, `Refund for KE-${o.number}`, `${rupees(refund)} has been returned to your wallet because ${o.service_name} was cancelled.\n${orderLink(o.id)}`);
    if (who.by === "customer") await tellWorker(q, o, `Cancelled: KE-${o.number}`, `${o.service_name}. The customer cancelled this order.`);
    await scheduleFileDeletion(q, o.id);
    return { ok: true as const, refunded: refund };
  });
}
