import { z } from "zod";
import type { Db } from "./db.ts";
/** Money comes straight from the wallet ledger, so it always agrees with it. Dates are whole days in India. */
export async function report(db: Db, from: string, to: string) {
  if (!z.iso.date().safeParse(from).success || !z.iso.date().safeParse(to).success || from > to) return null;
  const p = [from, to], within = (c: string) => `${c} >= $1::text::date::timestamp at time zone 'Asia/Kolkata' and ${c} < ($2::text::date + 1)::timestamp at time zone 'Asia/Kolkata'`;
  const money = Object.fromEntries((await db.query(`select type, sum(amount_paise)::text n from wallet_entries where ${within("created_at")} group by type`, p)).map((r) => [r.type, Number(r.n)])) as Record<string, number>;
  const [orders] = await db.query(`select (select count(*)::int from orders where ${within("submitted_at")}) placed,
    (select count(distinct order_id)::int from order_events where status='completed' and ${within("created_at")}) completed, (select count(*)::int from orders where ${within("cancelled_at")}) cancelled`, p);
  const services = await db.query<{ name: string; orders: number; paise: number }>(`select o.service_name name, count(distinct o.id)::int orders, (-sum(e.amount_paise))::text paise
    from wallet_entries e join orders o on o.id=e.order_id where e.type in ('charge','delivery_charge','refund') and ${within("e.created_at")} group by 1 order by sum(e.amount_paise)`, p);
  const m = (k: string) => money[k] ?? 0;
  return { orders: orders as { placed: number; completed: number; cancelled: number }, sales: 0 - (m("charge") + m("delivery_charge")), refunds: m("refund"), net: 0 - (m("charge") + m("delivery_charge") + m("refund")),
    topups: m("topup"), credits: m("manual_credit"), debits: 0 - m("manual_debit"), services: services.map((s) => ({ ...s, paise: Number(s.paise) })) };
}
/** The last six calendar months in India, oldest first, from the same ledger entries as `report`. */
export async function monthlyRevenue(db: Db) {
  const rows = await db.query<{ month: string; paise: string }>(`select to_char(m,'YYYY-MM') "month", coalesce(-sum(e.amount_paise),0)::text paise
    from generate_series(date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '5 months', date_trunc('month', now() at time zone 'Asia/Kolkata'), interval '1 month') m
    left join wallet_entries e on e.type in ('charge','delivery_charge','refund') and e.created_at >= m at time zone 'Asia/Kolkata' and e.created_at < (m + interval '1 month') at time zone 'Asia/Kolkata'
    group by m order by m`);
  return rows.map((r) => ({ month: r.month, paise: Number(r.paise) }));
}
