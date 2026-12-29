import { ArrowUpRight, Search } from "lucide-react";
import Link from "next/link";
import { Bars, DoneCard, Months, Ring } from "@/components/charts";
import { Empty, Notice, OrderTable, Stats, one, type SP } from "@/components/ui";
import { countByStatus, listOrders } from "@/lib/core/orders";
import { rupees } from "@/lib/core/pricing";
import { monthlyRevenue, report } from "@/lib/core/reports";
import { can, workers } from "@/lib/core/staff";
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
  const mine = orders && u.role === "staff" ? (await workers(db)).find((w) => w.id === u.id)?.open ?? 0 : null;
  const at = (s: string) => `/admin/orders?status=${s}`;
  const open = [{ label: "Quotes", n: (n.quote_requested ?? 0) + (n.quote_sent ?? 0), color: "#e8604c", href: at("quote_requested") }, { label: "New", n: n.received ?? 0, color: "#0f86ab", href: at("received") }, { label: "Design approval", n: n.design_approval ?? 0, color: "#f0a020", href: at("design_approval") }, { label: "In progress", n: n.in_progress ?? 0, color: "#4457b0", href: at("in_progress") }, { label: "Ready", n: n.ready ?? 0, color: "#2aae70", href: at("ready") }];
  const tiles: [string, string | number, string][] = [...(mine !== null ? [["My open orders", mine, "/admin/orders?who=me&status=open"]] as [string, number, string][] : orders ? [["New orders", n.received ?? 0, at("received")]] as [string, number, string][] : []), ...(wallet ? [["Held in wallets", rupees(held), "/admin/wallet"]] as [string, string, string][] : []), ...(day ? [["Revenue today", sign(day.net), "/admin/reports"]] as [string, string, string][] : []), ...(orders ? [["Quotes to send", n.quote_requested ?? 0, at("quote_requested")]] as [string, number, string][] : [])];
  const aside = orders || entries;
  return <div className={aside ? "beside" : undefined}><div className="min-w-0"><div className="head"><div><h1>{greeting()}, {u.name.split(" ")[0]}!</h1><p className="mt-1 text-lg text-mute">{orders ? "Here is what is happening in your shop." : "Choose a page from the menu."}</p></div>
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">{orders && <form action="/admin/orders" className="search min-w-0 flex-1 sm:w-64"><Search aria-hidden className="size-4.5" /><input name="q" type="search" aria-label="Search orders" placeholder="Search orders" /></form>}{tickets > 0 && <Link className="btn-quiet" href="/admin/support?status=open">Open tickets: {tickets}{tickets === 25 && "+"}</Link>}</div></div>
      {one((await searchParams).denied) && <Notice>Your account does not have access to that page.</Notice>}
      {!orders && !money && !wallet && <Empty>Your pages are in the menu.</Empty>}
      {tiles.length > 0 && <div className="mb-6"><Stats items={tiles} /></div>}
      {recent && <section className="card mb-6"><Title href="/admin/orders" label="All orders">Latest orders</Title>{recent.length ? <OrderTable rows={recent} base="/admin/orders" admin brief /> : <p className="text-mute">No orders yet. New orders will appear here.</p>}</section>}
      {month && <div className="panel grid gap-4 md:grid-cols-2"><section className="card"><Title href="/admin/reports" label="Reports">Sales by service</Title>{month.services.length ? <Bars rows={month.services.slice(0, 6)} /> : <p className="text-mute">No sales yet this month.</p>}<p className="mt-5 text-sm text-mute">{sign(month.net)} this month, after refunds.</p></section>{months && <section className="card"><Title href="/admin/reports" label="Reports">Monthly revenue</Title><Months data={months} /></section>}</div>}</div>
    {aside && <aside className="grid content-start gap-4 max-xl:md:grid-cols-2">{orders && <><section className="card"><Title href="/admin/orders" label="All orders">Open orders</Title><Ring data={open} label="open orders" /></section><DoneCard done={n.completed ?? 0} open={open.reduce((s, o) => s + o.n, 0)} /></>}
      {entries && <section className="card"><Title href="/admin/wallet" label="All wallet entries">Transactions</Title>{entries.length ? <ul className="divide-y divide-butter">{entries.map((e) => <li key={e.id} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><span className="block truncate font-medium">{ENTRY_TYPES[e.type]}</span><span className="block truncate text-sm text-mute">{e.customer}{e.order_number ? `, ${orderNumber(e.order_number)}` : ""}</span></span><span className="whitespace-nowrap font-semibold tabular-nums">{sign(e.amount_paise, "+")}</span></li>)}</ul> : <p className="text-mute">No wallet entries yet.</p>}</section>}</aside>}</div>;
}
