import { createHmac, timingSafeEqual } from "node:crypto";
import { json, type Db } from "./db.ts";
import { post } from "./wallet.ts";

export type Payment = { id: string; order_id: string | null; amount: number; currency: string; status: string; captured: boolean; created_at: number };
export type Gateway = ReturnType<typeof razorpay>;
export function razorpay(keyId: string, secret: string, fetcher: typeof fetch = fetch) {
  const call = async (path: string, body?: object) => {
    const r = await fetcher(`https://api.razorpay.com/v1${path}`, { method: body ? "POST" : "GET", cache: "no-store", signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}`, ...(body && { "Content-Type": "application/json" }) }, body: body && JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`Razorpay ${r.status}: ${j?.error?.description ?? "request failed"}`);
    return j;
  };
  return {
    createOrder: async (paise: number, topupId: string): Promise<string> =>
      (await call("/orders", { amount: paise, currency: "INR", receipt: topupId.replaceAll("-", ""), notes: { topup: topupId } })).id,
    orderPayments: async (orderId: string): Promise<Payment[]> => (await call(`/orders/${encodeURIComponent(orderId)}/payments`)).items,
    async payments(from: number, to: number): Promise<Payment[]> {
      const all: Payment[] = [];
      for (let skip = 0; ; skip += 100) {
        const { items } = await call(`/payments?from=${from}&to=${to}&count=100&skip=${skip}`);
        all.push(...items);
        if (items.length < 100) return all;
      }
    },
  };
}
/** `raw` must be the request body exactly as received. */
export function validSignature(raw: string, signature: string | null, secret: string) {
  const want = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex")), got = Buffer.from(signature ?? "");
  return want.length === got.length && timingSafeEqual(want, got);
}
export type Credit = "credited" | "already" | "ignored" | "unknown" | "mismatch";
/**
 * Safe to call any number of times, in any order, from the browser return, the webhook and the daily check.
 * A payment confirmed after the top-up expired is still credited: the customer has paid.
 */
export async function creditPayment(db: Db, p: Payment): Promise<Credit> {
  if (!p.captured || p.status !== "captured") return "ignored";
  if (!p.order_id) return "unknown";
  return db.tx(async (q) => {
    const [t] = await q.query("select * from topups where gateway_order_id=$1 and provider='razorpay' for update", [p.order_id]);
    if (!t) return "unknown" as const;
    if (t.status === "paid") return t.gateway_payment_id === p.id ? "already" as const : "mismatch" as const;
    if (p.currency !== "INR" || p.amount !== t.amount_paise) return "mismatch" as const;
    if ((await post(q, t.user_id, "topup", t.amount_paise, { topupId: t.id })) === null) throw new Error(`Top-up ${t.id} would take the wallet over its limit.`);
    await q.query("update topups set status='paid', settled_at=now(), gateway_payment_id=$2, gateway_paid_at=to_timestamp($3::int) where id=$1", [t.id, p.id, p.created_at]);
    return "credited" as const;
  });
}
export type Difference = { payment: string; paise: number; problem: string };
/** Compares one Indian day of gateway payments with wallet top-ups, and credits any that were missed. */
export async function checkDay(db: Db, gw: Pick<Gateway, "payments">, day: string) {
  const from = Date.parse(`${day}T00:00:00+05:30`) / 1000, captured = (await gw.payments(from, from + 86399)).filter((p) => p.captured);
  const differences: Difference[] = [];
  let matched = 0;
  const add = (p: Payment, problem: string) => differences.push({ payment: p.id, paise: p.amount, problem });
  for (const p of captured) {
    if (p.status === "refunded") { add(p, "Refunded in Razorpay. Check that the wallet was debited."); continue; }
    try {
      const r = await creditPayment(db, p);
      if (r === "already") matched++;
      else if (r === "credited") { matched++; add(p, "Was missing from the wallet. It has now been added."); }
      else add(p, r === "unknown" ? "Not linked to any wallet top-up." : "Amount or payment does not match the top-up.");
    } catch (e) { add(p, e instanceof Error ? e.message : "Could not be added."); }
  }
  const ours = await db.query("select gateway_payment_id id, amount_paise from topups where provider='razorpay' and status='paid' and gateway_paid_at >= to_timestamp($1::int) and gateway_paid_at < to_timestamp($1::int + 86400)", [from]);
  const seen = new Set(captured.map((p) => p.id));
  for (const t of ours) if (!seen.has(t.id)) differences.push({ payment: t.id, paise: t.amount_paise, problem: "In the wallet but not found in Razorpay." });
  await db.query(`insert into payment_checks(day,payments,matched,differences) values ($1::text::date,$2::int,$3::int,$4::text::jsonb)
    on conflict (day) do update set payments=excluded.payments, matched=excluded.matched, differences=excluded.differences, checked_at=now()`, [day, captured.length, matched, json(differences)]);
  return { payments: captured.length, matched, differences };
}
