import { TopupForm } from "@/components/topup-form";
import { UpiScanner } from "@/components/upi-scanner";
import { Ledger } from "@/components/ledger";
import { Head, Notice, one, type SP } from "@/components/ui";
import { rupees } from "@/lib/core/pricing";
import { getSettings } from "@/lib/core/settings";
import { listTopups } from "@/lib/core/wallet";
import { when } from "@/lib/format";
import { paymentMode } from "@/lib/payments";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Wallet" };
const RESULT = { paid: "Money added to your wallet.", failed: "The payment failed. Nothing was added.", expired: "The payment took too long and expired. Nothing was added." };
const STATUS = { pending: "Waiting", paid: "Added", failed: "Failed", expired: "Expired" };
export default async function Page({ searchParams }: SP) {
  const u = await requireCustomer(), sp = await searchParams, topups = await listTopups(await getDb(), u.id), lim = await getSettings(await getDb()), mode = paymentMode();
  const need = Number(one(sp.add)), value = Number.isInteger(need) && need > 0 && need <= lim.topupMax ? String(Math.max(need, lim.topupMin) / 100) : "";
  const quick = [500, 1000, 2000].filter((x) => x * 100 >= lim.topupMin && x * 100 <= lim.topupMax);
  const result = RESULT[one(sp.topup) as keyof typeof RESULT];
  return <><Head title="Wallet" />{result && <Notice>{result}</Notice>}
    <div className="mb-8 grid items-start gap-5 lg:grid-cols-2"><section className="card overflow-hidden !p-0"><div className="sky p-7 sm:p-8"><p>Current balance</p><p className="num mt-1 text-[3.25rem]">{rupees(u.wallet_paise)}</p><p className="mt-3 max-w-[19rem]">Use it for any order here. Cancelled orders are refunded to it.</p></div>
        {topups.length > 0 && <div className="p-6"><h3 className="mb-1">Recent top-ups</h3><ul>{topups.map((t) => <li key={t.id} className="flex justify-between gap-3 border-t border-line py-2"><span className="text-mute">{when(t.created_at)}</span><span className="tabular-nums">{rupees(t.amount_paise)} · {STATUS[t.status]}</span></li>)}</ul></div>}</section>
      <section className="card"><h2 className="mb-3">Add money</h2>{mode !== "razorpay" && lim.upiId ? <UpiScanner s={lim} user={u} paise={Number.isInteger(need) && need > 0 && need <= 10_000_000 ? need : 0} /> : mode !== "off" ? <>{mode === "test" && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-saffron">Test mode. No real money is taken.</p>}
        <TopupForm key={value} order={one(sp.order) ?? ""} start={value || String(quick[1] ?? quick[0] ?? "")} choices={quick} hint={`From ${rupees(lim.topupMin)} to ${rupees(lim.topupMax)}.`} /></> : <p className="text-mute">Adding money online is not available yet.</p>}</section></div>
    <h2 className="mb-3">Transaction history</h2><Ledger userId={u.id} sp={sp} /></>;
}
