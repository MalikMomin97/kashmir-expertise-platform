import { ArrowUpRight, Plus, Search } from "lucide-react";
import Link from "next/link";
import { ServiceGrid } from "@/components/service-grid";
import { Empty, OrderTable } from "@/components/ui";
import { countByStatus, listOrders, waitingForCustomer } from "@/lib/core/orders";
import { rupees } from "@/lib/core/pricing";
import { listServices } from "@/lib/core/services";
import { greeting, orderNumber } from "@/lib/format";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Home" };
export default async function Page() {
  const u = await requireCustomer(), db = await getDb();
  const services = await listServices(db, true), counts = await countByStatus(db, u.id), recent = (await listOrders(db, { userId: u.id })).rows.slice(0, 4), waiting = await waitingForCustomer(db, u.id);
  const active = (["quote_requested", "quote_sent", "received", "design_approval", "in_progress", "ready"] as const).reduce((n, s) => n + (counts[s] ?? 0), 0);
  const facts: [string, number][] = [["Active", active], ["Completed", counts.completed ?? 0], ["Waiting for you", waiting.length]];
  return <><div className="head"><div><h1>{greeting()}, {u.name.split(" ")[0]}</h1><p className="mt-1 text-mute">What would you like to print today?</p></div>
      <form action="/services" className="search w-full sm:w-80"><Search aria-hidden className="size-4.5" /><input name="q" type="search" aria-label="Search services" placeholder="Search services" /></form></div>
    {waiting.map((o) => <Link key={o.id} href={`/orders/${o.id}`} className="card mb-4 flex items-center justify-between gap-4 !border-gold !bg-[#fff8ec] !p-4"><span><span className="block font-semibold">{o.service_name}, {orderNumber(o.number)}</span><span className="text-sm text-mute">{o.status === "quote_sent" ? "Your quote is ready" : "Design ready for your approval"}</span></span><span className="btn btn-gold">Review</span></Link>)}
    <div className="grid gap-4 lg:grid-cols-[21rem_1fr]">
      <section className="sky low flex flex-col rounded-[20px] p-6 pb-18"><h2>Wallet balance</h2><p className="num mb-6 mt-2 text-[2.75rem]">{rupees(u.wallet_paise)}</p><Link className="btn btn-white mb-7 self-start" href="/wallet"><Plus aria-hidden className="size-4.5" />Add money</Link>
        <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-white/30 pt-4">{facts.map(([l, n]) => <div key={l} className="flex flex-col-reverse justify-end"><dt className="text-[0.8125rem] leading-tight">{l}</dt><dd className="num text-2xl">{n}</dd></div>)}</dl></section>
      <section className="card"><div className="mb-3 flex items-center justify-between"><h2>Recent orders</h2><Link className="btn-icon" href="/orders" aria-label="All my orders"><ArrowUpRight aria-hidden className="size-4.5" /></Link></div>
        {recent.length ? <OrderTable rows={recent} base="/orders" /> : <p className="text-mute">No orders yet. Choose a service below to start.</p>}</section></div>
    <div className="mb-4 mt-9 flex items-center justify-between"><h2 className="!text-2xl">Services</h2><Link className="link" href="/services">See all</Link></div>{services.length ? <ServiceGrid services={services} /> : <Empty>Nothing is available here right now.</Empty>}</>;
}
