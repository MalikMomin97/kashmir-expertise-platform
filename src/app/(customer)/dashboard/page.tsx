import { ArrowUpRight, Check, Circle, Plus, Search } from "lucide-react";
import Link from "next/link";
import { ServiceGrid } from "@/components/service-grid";
import { stepsFor } from "@/components/charts";
import { Empty, OrderTable } from "@/components/ui";
import { countByStatus, listOrders, waitingForCustomer } from "@/lib/core/orders";
import { rupees } from "@/lib/core/pricing";
import { listServices } from "@/lib/core/services";
import { orderNumber } from "@/lib/format";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Home" };
export default async function Page() {
  const u = await requireCustomer(), db = await getDb();
  const services = await listServices(db, true), counts = await countByStatus(db, u.id), recent = (await listOrders(db, { userId: u.id })).rows.slice(0, 4), waiting = await waitingForCustomer(db, u.id);
  const active = (["quote_requested", "quote_sent", "received", "design_approval", "in_progress", "ready"] as const).reduce((n, s) => n + (counts[s] ?? 0), 0);
  const facts: [string, number][] = [["Active orders", active], ["Completed orders", counts.completed ?? 0], ["Waiting for you", waiting.length]];
  const current = recent.find((o) => !["draft", "completed", "cancelled"].includes(o.status)), steps = current && stepsFor(current.status);
  return <div className="beside"><div className="min-w-0"><h1>Welcome{recent.length ? " back" : ""}, {u.name.split(" ")[0]}!</h1><p className="mb-6 mt-1 text-lg text-mute">What would you like to print today?</p>
      {waiting.map((o) => <Link key={o.id} href={`/orders/${o.id}`} className="mb-4 flex items-center justify-between gap-4 rounded-xl bg-butter p-4"><span><span className="block font-bold">{o.service_name}, {orderNumber(o.number)}</span><span className="text-sm">{o.status === "quote_sent" ? "Your quote is ready" : "Design ready for your approval"}</span></span><span className="btn btn-dark">Review</span></Link>)}
      <section className="sky mb-7 grid gap-6 rounded-xl p-6 sm:grid-cols-2 sm:p-7"><div><h2 className="!text-base">Wallet balance</h2><p className="num mb-4 mt-1 text-[2.5rem]">{rupees(u.wallet_paise)}</p><Link className="btn" href="/wallet"><Plus aria-hidden className="size-4.5" />Add money</Link></div>
        <form action="/services"><label className="label" htmlFor="find">Find a service</label><div className="search !bg-white"><Search aria-hidden className="size-4.5" /><input id="find" name="q" type="search" placeholder="Visiting cards, banner…" /></div></form></section>
      <section className="panel mb-7"><div className="mb-4 flex items-center justify-between"><h2>Services</h2><Link className="link" href="/services">See all</Link></div>{services.length ? <ServiceGrid services={services.slice(0, 6)} /> : <Empty>Nothing is available here right now.</Empty>}</section>
      <section className="card"><div className="mb-3 flex items-center justify-between"><h2>Recent orders</h2><Link className="btn-icon" href="/orders" aria-label="All my orders"><ArrowUpRight aria-hidden className="size-4.5" /></Link></div>{recent.length ? <OrderTable rows={recent} base="/orders" /> : <p className="text-mute">No orders yet. Choose a service to start.</p>}</section></div>
    <aside className="grid content-start gap-4 max-xl:-order-none max-xl:sm:grid-cols-2">
      <section className="card"><h2>Order progress</h2>{current && steps ? <><Link className="mt-1 block text-mute hover:underline" href={`/orders/${current.id}`}>{current.service_name}, {orderNumber(current.number)}</Link><div className="my-3 flex items-center gap-3"><span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-butter"><span className="growx block h-full rounded-full bg-sun" style={{ width: `${steps.percent}%` }} /></span><span className="font-semibold">{steps.percent}%</span></div>
        <ul className="space-y-2.5">{steps.list.map((s) => <li key={s.label} className={`flex items-center gap-3 ${s.done ? "text-mute line-through" : s.now ? "font-bold" : ""}`}>{s.done ? <Check aria-hidden className="size-5 rounded-full bg-navy p-1 text-white" /> : <Circle aria-hidden className={`size-5 ${s.now ? "fill-gold" : ""}`} />}{s.label}</li>)}</ul></> : <p className="mt-2 text-mute">Your next order will show here, step by step.</p>}</section>
      <section className="card"><h2 className="mb-3">Your stats</h2><dl className="space-y-2.5">{facts.map(([l, n]) => <div key={l} className="flex flex-row-reverse justify-end gap-4"><dt>{l}</dt><dd className="min-w-5 font-bold tabular-nums">{n}</dd></div>)}</dl></section></aside></div>;
}
