import { Months } from "@/components/charts";
import { Empty, Head, one, type SP } from "@/components/ui";
import { rupees } from "@/lib/core/pricing";
import { monthlyRevenue, report } from "@/lib/core/reports";
import { indiaDate } from "@/lib/format";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Reports" };
const money = (p: number) => (p < 0 ? "−" : "") + rupees(Math.abs(p));
export default async function Page({ searchParams }: SP) {
  await requireStaff("reports");
  const sp = await searchParams, from = one(sp.from) || indiaDate().slice(0, 8) + "01", to = one(sp.to) || indiaDate(), db = await getDb(), r = await report(db, from, to), months = await monthlyRevenue(db);
  const row = (l: string, v: string | number, strong = false) => <div key={l} className={`flex justify-between gap-4 py-2 ${strong ? "font-semibold" : ""}`}><dt>{l}</dt><dd className="tabular-nums">{v}</dd></div>;
  return <><Head title="Reports" /><form className="mb-6 flex flex-wrap items-end gap-3"><div><label className="label" htmlFor="from">From</label><input id="from" name="from" type="date" className="input" defaultValue={from} /></div><div><label className="label" htmlFor="to">To</label><input id="to" name="to" type="date" className="input" defaultValue={to} /></div><button className="btn-quiet">Show</button></form>
    {!r ? <Empty>Choose a start date on or before the end date.</Empty> : <div className="grid items-start gap-5 lg:grid-cols-2">
      <section className="card"><h2>Sales</h2><dl className="divide-y divide-line">{[row("Orders and delivery paid", money(r.sales)), row("Refunds", money(0 - r.refunds)), row("Net sales", money(r.net), true)]}</dl></section>
      <section className="card"><h2>Orders</h2><dl className="divide-y divide-line">{[row("Placed", r.orders.placed), row("Completed", r.orders.completed), row("Cancelled", r.orders.cancelled)]}</dl></section>
      <section className="card"><h2>Wallet money</h2><dl className="divide-y divide-line">{[row("Added by customers", money(r.topups)), row("Added by shop", money(r.credits)), row("Taken by shop", money(0 - r.debits))]}</dl></section>
      <section className="card"><h2>Net sales by service</h2>{r.services.length ? <dl className="divide-y divide-line">{r.services.map((s) => row(`${s.name} (${s.orders} ${s.orders === 1 ? "order" : "orders"})`, money(s.paise)))}</dl> : <p className="mt-2 text-mute">No sales in these dates.</p>}</section></div>}
    <section className="card mt-5"><h2 className="mb-4">Monthly revenue</h2><Months data={months} /></section></>;
}
