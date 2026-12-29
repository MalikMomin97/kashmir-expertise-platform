import { ArrowUpRight, Search } from "lucide-react";
import Link from "next/link";
import { Bars, DoneCard, Months, Ring } from "@/components/charts";
import { Empty, Notice, OrderTable, one, type SP } from "@/components/ui";
import { countByStatus, listOrders } from "@/lib/core/orders";
import { rupees } from "@/lib/core/pricing";
import { monthlyRevenue, report } from "@/lib/core/reports";
import { can } from "@/lib/core/staff";
import { ENTRY_TYPES, ledger, walletTotal } from "@/lib/core/wallet";
import { listTickets } from "@/lib/core/workflow";
import { greeting, indiaDate, orderNumber } from "@/lib/format";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Dashboard" };
const sign = (p: number, plus = "") => (p < 0 ? "−" : plus) + rupees(Math.abs(p));
const Title = ({ children, href, label }: { children: string; href: string; label: string }) => <div className="mb-4 flex items-center justify-between gap-3"><h2>{children}</h2><Link className="btn-icon" href={href} aria-label={label}><ArrowUpRight aria-hidden className="size-4.5" /></Link></div>;
export default async function Page({ searchParams }: SP) {
  const u = await requireStaff(), db = await getDb(), today = indiaDate(), orders = can(u, "orders"), money = can(u, "reports"), wallet = can(u, "wallet");
  const n = orders ? await countByStatus(db) : {}, recent = orders ? (await listOrders(db, {})).rows.slice(0, 4) : null;
  const day = money ? await report(db, today, today) : null, month = money ? await report(db, today.slice(0, 8) + "01", today) : null, months = money ? await monthlyRevenue(db) : null;
  const entries = wallet ? (await ledger(db, {})).rows.slice(0, 4) : null, held = wallet ? await walletTotal(db) : 0, tickets = can(u, "support") ? (await listTickets(db, null, "open")).rows.length : 0;
  const at = (s: string) => `/admin/orders?status=${s}`;
  const open = [{ label: "Quotes", n: (n.quote_requested ?? 0) + (n.quote_sent ?? 0), color: "var(--color-coral)", href: at("quote_requested") }, { label: "New", n: n.received ?? 0, color: "var(--color-sky)", href: at("received") }, { label: "Design approval", n: n.design_approval ?? 0, color: "var(--color-amber)", href: at("design_approval") }, { label: "In progress", n: n.in_progress ?? 0, color: "var(--color-violet)", href: at("in_progress") }, { label: "Ready", n: n.ready ?? 0, color: "var(--color-mint)", href: at("ready") }];
  const figures: [string, string][] = [...(day ? [["Today", sign(day.net)]] as [string, string][] : []), ...(month ? [["This month", sign(month.net)]] as [string, string][] : []), ...(wallet ? [["Held in wallets", rupees(held)]] as [string, string][] : [])];
  return <><div className="head"><div><h1>{greeting()}, {u.name.split(" ")[0]}</h1><p className="mt-1 text-mute">{orders ? "Here is what is happening in your shop." : "Choose a page from the menu."}</p></div>
      <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">{orders && <form action="/admin/orders" className="search min-w-0 flex-1 sm:w-72"><Search aria-hidden className="size-4.5" /><input name="q" type="search" aria-label="Search orders" placeholder="Search orders or customers" /></form>}{tickets > 0 && <Link className="btn-quiet" href="/admin/support?status=open">Open tickets: {tickets}{tickets === 25 && "+"}</Link>}</div></div>
    {one((await searchParams).denied) && <Notice>Your account does not have access to that page.</Notice>}
    {!orders && !money && !wallet && <Empty>Your pages are in the menu.</Empty>}
    {recent && <div className="mb-4 grid gap-4 xl:grid-cols-[1fr_20rem]"><section className="card"><Title href="/admin/orders" label="All orders">Latest orders</Title>{recent.length ? <OrderTable rows={recent} base="/admin/orders" admin brief /> : <p className="text-mute">No orders yet. New orders will appear here.</p>}</section>
      <section className="card"><Title href="/admin/orders" label="All orders">Open orders</Title><Ring data={open} label="open orders" /></section></div>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1.35fr_1fr]">
      {month && <section className="card"><Title href="/admin/reports" label="Reports">Sales by service</Title>{month.services.length ? <Bars rows={month.services.slice(0, 6)} /> : <p className="text-mute">No sales yet this month.</p>}{month.services.length > 0 && <p className="mt-5 text-sm text-mute">This month, after refunds.</p>}</section>}
      {figures.length > 0 && <section className="card"><Title href={wallet ? "/admin/wallet" : "/admin/reports"} label={wallet ? "All wallet entries" : "Reports"}>Money overview</Title><dl className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-3">{figures.map(([l, v]) => <div key={l}><dt className="text-sm text-mute">{l}</dt><dd className="num text-xl">{v}</dd></div>)}</dl>
        {entries && (entries.length ? <ul className="space-y-2">{entries.map((e) => <li key={e.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#f5f8fb] px-3.5 py-2.5"><span className="min-w-0"><span className="block truncate font-medium">{ENTRY_TYPES[e.type]}{e.order_number ? ` ${orderNumber(e.order_number)}` : ""}</span><span className="block truncate text-sm text-mute">{e.customer}</span></span><span className="whitespace-nowrap font-semibold tabular-nums">{sign(e.amount_paise, "+")}</span></li>)}</ul> : <p className="text-mute">No wallet entries yet.</p>)}</section>}
      {(months || orders) && <div className="grid gap-4 md:max-xl:col-span-2 md:max-xl:grid-cols-2">{months && <section className="card"><Title href="/admin/reports" label="Reports">Monthly revenue</Title><Months data={months} /></section>}{orders && <DoneCard done={n.completed ?? 0} open={open.reduce((s, o) => s + o.n, 0)} />}</div>}</div></>;
}
