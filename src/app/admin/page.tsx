import { Search } from "lucide-react";
import Link from "next/link";
import { Empty, Notice, OrderTable, Stats, one, type SP } from "@/components/ui";
import { countByStatus, listOrders } from "@/lib/core/orders";
import { moneyToDo } from "@/lib/core/payments";
import { rupees } from "@/lib/core/pricing";
import { report } from "@/lib/core/reports";
import { can, workers } from "@/lib/core/staff";
import { listTickets } from "@/lib/core/workflow";
import { greeting, indiaDate } from "@/lib/format";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Dashboard" };
const SHOWN = 8;
/** Only what needs doing today. Totals and charts are on Reports, past payments are on Payments. */
export default async function Page({ searchParams }: SP) {
  const u = await requireStaff(), db = await getDb(), today = indiaDate(), orders = can(u, "orders"), at = (s: string) => `/admin/orders?status=${s}`;
  const n = orders ? await countByStatus(db) : {}, open = orders ? await listOrders(db, { status: "open" }) : null, day = can(u, "reports") ? await report(db, today, today) : null;
  const tickets = can(u, "support") ? (await listTickets(db, null, "open")).rows.length : 0;
  const money = orders && can(u, "wallet") ? await moneyToDo(db) : null;
  const mine = orders && u.role === "staff" ? (await workers(db)).find((w) => w.id === u.id)?.open ?? 0 : null;
  const tiles: [string, string | number, string][] = [];
  if (orders) tiles.push(mine !== null ? ["My open orders", mine, "/admin/orders?who=me&status=open"] : ["New orders", n.received ?? 0, at("received")], ["Quotes to send", n.quote_requested ?? 0, at("quote_requested")], ["Ready", n.ready ?? 0, at("ready")]);
  if (day) tiles.push(["Revenue today", (day.net < 0 ? "−" : "") + rupees(Math.abs(day.net)), "/admin/reports"]);
  return <><div className="head"><h1>{greeting()}, {u.name.split(" ")[0]}!</h1>
      <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">{orders && <form action="/admin/orders" className="search min-w-0 flex-1 sm:w-64"><Search aria-hidden className="size-4.5" /><input name="q" type="search" aria-label="Search orders" placeholder="Search orders" /></form>}{money && money.checks > 0 && <Link className="btn" href={at("unpaid")}>Payments to check: {money.checks}</Link>}{money && money.refunds > 0 && <Link className="btn-quiet" href={at("refund")}>Refunds to send: {money.refunds}</Link>}{tickets > 0 && <Link className="btn-quiet" href="/admin/support?status=open">Open tickets: {tickets}{tickets === 25 && "+"}</Link>}</div></div>
    {one((await searchParams).denied) && <Notice>Your account does not have access to that page.</Notice>}
    {tiles.length ? <div className="mb-6"><Stats items={tiles} /></div> : <Empty>Your pages are in the menu.</Empty>}
    {open && <section className="card"><div className="mb-4 flex items-center justify-between gap-3"><h2>Open orders</h2>{open.total > SHOWN && <Link className="link" href="/admin/orders?status=open">See all {open.total}</Link>}</div>{open.rows.length ? <OrderTable rows={open.rows.slice(0, SHOWN)} base="/admin/orders" admin /> : <p className="text-mute">No open orders. New orders will appear here.</p>}</section>}</>;
}
