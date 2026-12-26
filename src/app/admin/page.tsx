import Link from "next/link";
import { Empty, Head, Notice, OrderList, one, type SP } from "@/components/ui";
import { can } from "@/lib/core/staff";
import { listTickets } from "@/lib/core/workflow";
import { countByStatus, listOrders } from "@/lib/core/orders";
import { STATUSES, type Status } from "@/lib/core/types";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Admin" };
export default async function Page({ searchParams }: SP) {
  const u = await requireStaff(), denied = one((await searchParams).denied) && <Notice>Your account does not have access to that page.</Notice>;
  if (!can(u, "orders")) return <>{denied}<Head title={`Hello, ${u.name}`} /><Empty>Choose a page from the menu.</Empty></>;
  const db = await getDb(), counts = await countByStatus(db), recent = await listOrders(db, {}), open = can(u, "support") ? (await listTickets(db, null, "open")).rows.length : 0;
  return <>{denied}<Head title="Overview">{open > 0 && <Link className="btn-quiet" href="/admin/support?status=open">Open tickets: {open}{open === 25 && "+"}</Link>}</Head>{recent.total ? <><ul className="mb-6 flex flex-wrap gap-2">{(Object.keys(STATUSES) as Status[]).filter((s) => counts[s]).map((s) =>
    <li key={s}><Link className="btn-quiet" href={`/admin/orders?status=${s}`}>{STATUSES[s]}: {counts[s]}</Link></li>)}</ul>
    <h2 className="mb-3">Latest orders</h2><OrderList rows={recent.rows.slice(0, 10)} base="/admin/orders" admin /></> : <Empty>No orders yet. New orders will appear here.</Empty>}</>;
}
