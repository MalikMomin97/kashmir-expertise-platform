import Link from "next/link";
import { Empty, Filters, Head, OrderTable, Pages, Stats, one, type SP } from "@/components/ui";
import { countByStatus, listOrders } from "@/lib/core/orders";
import { workers } from "@/lib/core/staff";
import { STATUSES, type Status } from "@/lib/core/types";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Orders" };
export default async function Page({ searchParams }: SP) {
  const u = await requireStaff("orders");
  const sp = await searchParams, q = one(sp.q), status = one(sp.status), who = one(sp.who), db = await getDb(), n = await countByStatus(db);
  const r = await listOrders(db, { q, status, page: Number(one(sp.page)), worker: who === "me" ? u.id : who }), people = (await workers(db)).filter((p) => p.id !== u.id), at = (s: Status) => `/admin/orders?status=${s}`;
  return <><Head title="Orders"><Link className="btn-quiet" href="/admin/orders?who=me&status=open">My open orders</Link></Head><div className="mb-5"><Stats items={[["New orders", n.received ?? 0, at("received")], ["Design approval", n.design_approval ?? 0, at("design_approval")], ["In progress", n.in_progress ?? 0, at("in_progress")], ["Quotes to send", n.quote_requested ?? 0, at("quote_requested")]]} /></div>
    <Filters q={q} status={status} options={(Object.keys(STATUSES) as Status[]).filter((s) => s !== "draft")} placeholder="Order number, customer name or mobile" who={who === u.id ? "me" : who} people={[["me", "My orders"], ...people.map((p): [string, string] => [p.id, p.name])]} />
    {r.rows.length ? <div className="card"><OrderTable rows={r.rows} base="/admin/orders" admin /></div> : <Empty>{q || status || who ? "No orders match this search." : "No orders yet."}</Empty>}<Pages page={r.page} pages={r.pages} params={{ q, status, who }} /></>;
}
