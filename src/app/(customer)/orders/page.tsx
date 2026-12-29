import { Empty, Filters, Head, OrderTable, Pages, one, type SP } from "@/components/ui";
import { listOrders } from "@/lib/core/orders";
import { STATUSES, type Status } from "@/lib/core/types";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "My orders" };
export default async function Page({ searchParams }: SP) {
  const u = await requireCustomer(), sp = await searchParams, q = one(sp.q), status = one(sp.status);
  const r = await listOrders(await getDb(), { userId: u.id, q, status, page: Number(one(sp.page)) });
  return <><Head title="My orders" /><Filters q={q} status={status} options={Object.keys(STATUSES) as Status[]} placeholder="Order number or service" />
    {r.rows.length ? <div className="card"><OrderTable rows={r.rows} base="/orders" /></div> : <Empty>{q || status ? "No orders match this search." : "You have not placed any orders yet."}</Empty>}
    <Pages page={r.page} pages={r.pages} params={{ q, status }} /></>;
}
