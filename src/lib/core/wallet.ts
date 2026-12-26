import { z } from "zod";
import { uniqueViolation, type Db, type Q } from "./db.ts";
import { allow, fail, type Result } from "./auth.ts";
import { log } from "./events.ts";
import { MAX_ORDER_PAISE, rupees } from "./pricing.ts";

export const ENTRY_TYPES = { topup: "Money added", charge: "Order payment", delivery_charge: "Delivery payment", refund: "Refund", manual_credit: "Credit by shop", manual_debit: "Debit by shop" } as const;
export type EntryType = keyof typeof ENTRY_TYPES;
export type Entry = {
  id: string; user_id: string; type: EntryType; amount_paise: number; balance_after: number; order_id: string | null;
  order_number: number | null; order_name: string | null; reason: string; created_at: Date; customer: string; staff: string | null;
};
export type Topup = { id: string; user_id: string; amount_paise: number; status: "pending" | "paid" | "failed" | "expired"; expires_at: Date; created_at: Date; provider: "test" | "razorpay"; gateway_order_id: string | null };
export const MAX_WALLET_PAISE = MAX_ORDER_PAISE;

type Ref = { orderId?: string; topupId?: string; reason?: string; by?: string; requestId?: string };
/**
 * The only way money moves. Must run inside a transaction. The update locks the customer's row,
 * so entries are written one at a time and each running balance is right.
 * Returns null, having changed nothing, when the wallet would go below zero or over the limit.
 */
export async function post(q: Q, userId: string, type: EntryType, paise: number, ref: Ref): Promise<number | null> {
  const [u] = await q.query(`update users set wallet_paise = wallet_paise + $2::int
    where id=$1 and wallet_paise::bigint + $2::int between 0 and ${MAX_WALLET_PAISE} returning wallet_paise`, [userId, paise]);
  if (!u) return null;
  await q.query(`insert into wallet_entries(user_id,type,amount_paise,balance_after,order_id,topup_id,reason,created_by,request_id)
    values ($1,$2,$3::int,$4::int,$5,$6,$7,$8,$9)`,
    [userId, type, paise, u.wallet_paise, ref.orderId ?? null, ref.topupId ?? null, ref.reason ?? "", ref.by ?? null, ref.requestId ?? null]);
  return u.wallet_paise;
}
export async function balance(q: Q, userId: string): Promise<number> {
  return (await q.query("select wallet_paise from users where id=$1", [userId]))[0]?.wallet_paise ?? 0;
}

/** "250" or "250.50" to paise; null when it is not a plain amount. */
export function parseRupees(s: string): number | null {
  const t = s.trim().replace(/[₹,\s]/g, "");
  return /^\d{1,9}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}

export async function startTopup(db: Db, userId: string, amount: string, limits: { topupMin: number; topupMax: number }, provider: "test" | "razorpay" = "test"): Promise<Result<{ id: string }>> {
  const p = parseRupees(amount);
  if (p === null) return fail("amount", "Enter an amount, such as 500.");
  if (p < limits.topupMin || p > limits.topupMax) return fail("amount", `Add between ${rupees(limits.topupMin)} and ${rupees(limits.topupMax)}.`);
  if (!(await allow(db, `topup:${userId}`, 20, 60))) return fail("amount", "Too many attempts. Please try again in an hour.");
  const [t] = await db.query("insert into topups(user_id,amount_paise,provider,expires_at) values ($1,$2::int,$3,now() + interval '15 minutes') returning id", [userId, p, provider]);
  return { ok: true, id: t.id };
}
const expireTopups = (q: Q) => q.query("update topups set status='expired', settled_at=now() where status='pending' and expires_at <= now()");
export async function getTopup(db: Db, id: string, userId: string): Promise<Topup | null> {
  if (!z.uuid().safeParse(id).success) return null;
  await expireTopups(db);
  return (await db.query<Topup>("select * from topups where id=$1 and user_id=$2", [id, userId]))[0] ?? null;
}
export async function listTopups(db: Db, userId: string) {
  await expireTopups(db);
  return db.query<Topup>("select * from topups where user_id=$1 order by created_at desc limit 5", [userId]);
}
/** Safe to repeat: a top-up that is already settled is never credited again. */
export async function settleTopup(db: Db, id: string, userId: string, paid: boolean): Promise<Result<{ status: Topup["status"] }>> {
  if (!z.uuid().safeParse(id).success) return fail("form", "This payment could not be found.");
  return db.tx(async (q) => {
    const [t] = await q.query<Topup & { expired: boolean }>("select *, expires_at <= now() expired from topups where id=$1 and user_id=$2 and provider='test' for update", [id, userId]);
    if (!t) return fail("form", "This payment could not be found.");
    if (t.status !== "pending") return { ok: true as const, status: t.status };
    const status = t.expired ? "expired" as const : paid ? "paid" as const : "failed" as const;
    if (status === "paid" && (await post(q, userId, "topup", t.amount_paise, { topupId: t.id })) === null) return fail("form", `A wallet can hold up to ${rupees(MAX_WALLET_PAISE)}.`);
    await q.query("update topups set status=$2, settled_at=now() where id=$1", [id, status]);
    return { ok: true as const, status };
  });
}

/** `requestId` comes from the page, so sending the same form twice counts once. */
export async function adjustWallet(db: Db, by: string, raw: { userId: string; requestId: string; direction: string; amount: string; reason: string }): Promise<Result> {
  const { userId, requestId, direction } = raw, reason = raw.reason.trim(), p = parseRupees(raw.amount);
  if (!z.uuid().safeParse(userId).success || !z.uuid().safeParse(requestId).success) return fail("form", "Please reload the page and try again.");
  if (direction !== "credit" && direction !== "debit") return fail("direction", "Choose add or take.");
  if (!p) return fail("amount", "Enter an amount above ₹0.");
  if (reason.length < 3 || reason.length > 300) return fail("reason", "Enter a reason of 3 to 300 characters. The customer will see it.");
  try {
    return await db.tx(async (q) => {
      const [c] = await q.query("select name from users where id=$1 and role='customer'", [userId]);
      if (!c) return fail("form", "This customer could not be found.");
      const b = await post(q, userId, direction === "credit" ? "manual_credit" : "manual_debit", direction === "credit" ? p : -p, { reason, by, requestId });
      if (b !== null) await log(q, by, direction === "credit" ? "Added wallet money" : "Took wallet money", c.name, `${rupees(p)}. ${reason}`);
      return b === null ? fail("amount", direction === "debit" ? "The wallet does not have that much." : `A wallet can hold up to ${rupees(MAX_WALLET_PAISE)}.`) : { ok: true as const };
    });
  } catch (e) { if (uniqueViolation(e)?.includes("request")) return { ok: true }; throw e; }
}

export type LedgerFilter = { userId?: string; type?: string; from?: string; to?: string };
const day = (s: string | undefined) => (s && z.iso.date().safeParse(s).success ? s : null);
/** Dates are whole days in India. */
function ledgerQuery(f: LedgerFilter) {
  const from = day(f.from), to = day(f.to);
  return {
    sql: `from wallet_entries e join users u on u.id=e.user_id left join orders o on o.id=e.order_id left join users s on s.id=e.created_by
      where ($1::uuid is null or e.user_id=$1::uuid) and ($2::text is null or e.type=$2)
      and ($3::text is null or e.created_at >= $3::text::date::timestamp at time zone 'Asia/Kolkata')
      and ($4::text is null or e.created_at < ($4::text::date + 1)::timestamp at time zone 'Asia/Kolkata')`,
    params: [f.userId ?? null, f.type && Object.hasOwn(ENTRY_TYPES, f.type) ? f.type : null, from, to],
  };
}
const COLS = "e.id::text id,e.user_id,e.type,e.amount_paise,e.balance_after,e.order_id,o.number order_number,o.service_name order_name,e.reason,e.created_at,u.name customer,s.name staff";
export async function ledger(db: Db, f: LedgerFilter, page = 1) {
  const { sql, params } = ledgerQuery(f), size = 25;
  page = Math.max(1, Math.min(10000, Math.floor(page || 1)));
  const rows = await db.query<Entry>(`select ${COLS} ${sql} order by e.id desc limit ${size} offset ${(page - 1) * size}`, params);
  const [c] = await db.query(`select count(*)::int n ${sql}`, params);
  return { rows, total: c.n as number, page, pages: Math.max(1, Math.ceil(c.n / size)) };
}

/** Text a customer typed must not run as a formula when the file opens in Excel. */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replaceAll('"', '""')}"`;
export const describe = (e: Entry) => [ENTRY_TYPES[e.type], e.order_number && `KE-${e.order_number} ${e.order_name}`, e.reason].filter(Boolean).join(": ");
export async function ledgerCsv(db: Db, f: LedgerFilter, admin: boolean) {
  const { sql, params } = ledgerQuery(f);
  const rows = await db.query<Entry>(`select ${COLS} ${sql} order by e.id desc`, params);
  const ist = (d: Date) => new Date(new Date(d).getTime() + 19800000).toISOString().slice(0, 19).replace("T", " ");
  const money = (p: number) => (p / 100).toFixed(2);
  const head = ["Date (IST)", ...(admin ? ["Customer"] : []), "Type", "Order", "Reason", "Amount (INR)", "Balance (INR)", ...(admin ? ["Entered by"] : [])];
  const lines = rows.map((e) => [cell(ist(e.created_at)), ...(admin ? [cell(e.customer)] : []), cell(ENTRY_TYPES[e.type]), cell(e.order_number ? `KE-${e.order_number}` : ""), cell(e.reason),
    money(e.amount_paise), money(e.balance_after), ...(admin ? [cell(e.staff ?? "")] : [])].join(","));
  return "\ufeff" + [head.map(cell).join(","), ...lines].join("\r\n") + "\r\n";
}
export const walletTotal = async (db: Db): Promise<number> => Number((await db.query("select coalesce(sum(wallet_paise),0)::text n from users"))[0].n);
