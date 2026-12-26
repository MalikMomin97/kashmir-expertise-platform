import { ActionForm } from "@/components/form";
import { Ledger } from "@/components/ledger";
import { Head, Notice, one, type SP } from "@/components/ui";
import { rupees } from "@/lib/core/pricing";
import { getSettings } from "@/lib/core/settings";
import { listTopups } from "@/lib/core/wallet";
import { when } from "@/lib/format";
import { paymentMode } from "@/lib/payments";
import { getDb, requireCustomer } from "@/lib/server";
import { topupAction } from "@/app/actions";
export const metadata = { title: "Wallet" };
const RESULT = { paid: "Money added to your wallet.", failed: "The payment failed. Nothing was added.", expired: "The payment took too long and expired. Nothing was added." };
const STATUS = { pending: "Waiting", paid: "Added", failed: "Failed", expired: "Expired" };
export default async function Page({ searchParams }: SP) {
  const u = await requireCustomer(), sp = await searchParams, topups = await listTopups(await getDb(), u.id), lim = await getSettings(await getDb()), mode = paymentMode();
  const need = Number(one(sp.add)), value = Number.isInteger(need) && need > 0 && need <= lim.topupMax ? String(Math.max(need, lim.topupMin) / 100) : "";
  const result = RESULT[one(sp.topup) as keyof typeof RESULT];
  return <><Head title="Wallet" />{result && <Notice>{result}</Notice>}
    <div className="mb-8 grid items-start gap-5 lg:grid-cols-2"><section className="card"><h2>Balance</h2><p className="mt-1 text-3xl font-semibold tabular-nums">{rupees(u.wallet_paise)}</p><p className="mt-2 text-mute">Use it for any order here. Cancelled orders are refunded to it.</p>
        {topups.length > 0 && <><h3 className="mb-1 mt-5 font-medium">Recent top-ups</h3><ul>{topups.map((t) => <li key={t.id} className="flex justify-between gap-3 border-t border-line py-2"><span className="text-mute">{when(t.created_at)}</span><span className="tabular-nums">{rupees(t.amount_paise)} · {STATUS[t.status]}</span></li>)}</ul></>}</section>
      <section className="card"><h2 className="mb-3">Add money</h2>{mode !== "off" ? <>{mode === "test" && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-saffron">Test mode. No real money is taken.</p>}
        <ActionForm action={topupAction} submit="Continue" hidden={{ order: one(sp.order) ?? "" }} fields={[{ name: "amount", label: "Amount (₹)", inputMode: "decimal", value, hint: `From ${rupees(lim.topupMin)} to ${rupees(lim.topupMax)}.` }]} /></> : <p className="text-mute">Adding money online is not available yet.</p>}</section></div>
    <h2 className="mb-3">Wallet entries</h2><Ledger userId={u.id} sp={sp} /></>;
}
