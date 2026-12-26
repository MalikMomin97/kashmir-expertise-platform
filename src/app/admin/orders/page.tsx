import { Empty, Filters, Head, OrderList, Pages, one, type SP } from "@/components/ui";
import { listOrders } from "@/lib/core/orders";
import { STATUSES, type Status } from "@/lib/core/types";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Orders" };
export default async function Page({ searchParams }: SP) {
  await requireStaff("orders");
  const sp = await searchParams, q = one(sp.q), status = one(sp.status);
  const r = await listOrders(await getDb(), { q, status, page: Number(one(sp.page)) });
  return <><Head title="Orders" /><Filters q={q} status={status} options={(Object.keys(STATUSES) as Status[]).filter((s) => s !== "draft")} placeholder="Order number, customer name or mobile" />
    {r.rows.length ? <OrderList rows={r.rows} base="/admin/orders" admin /> : <Empty>{q || status ? "No orders match this search." : "No orders yet."}</Empty>}<Pages page={r.page} pages={r.pages} params={{ q, status }} /></>;
}
