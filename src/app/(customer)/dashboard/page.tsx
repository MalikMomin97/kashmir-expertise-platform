import Link from "next/link";
import { ServiceGrid } from "@/components/service-grid";
import { Empty, OrderList } from "@/components/ui";
import { countByStatus, listOrders } from "@/lib/core/orders";
import { rupees } from "@/lib/core/pricing";
import { listServices } from "@/lib/core/services";
import { STATUSES, type Status } from "@/lib/core/types";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Dashboard" };
export default async function Page() {
  const u = await requireCustomer(), db = await getDb();
  const [services, counts, recent] = [await listServices(db, true), await countByStatus(db, u.id), await listOrders(db, { userId: u.id })];
  const shown = (Object.keys(STATUSES) as Status[]).filter((s) => counts[s]);
  return <><div className="mb-6 flex flex-wrap items-center justify-between gap-4"><div><h1>Hello, {u.name.split(" ")[0]}</h1><p className="mt-1 text-mute">What would you like to order?</p></div>
      <div className="card flex items-center gap-5 py-3"><p><span className="block text-sm text-mute">Wallet balance</span><span className="text-xl font-semibold tabular-nums">{rupees(u.wallet_paise)}</span></p><Link className="btn" href="/wallet">Add money</Link></div></div>
    <ServiceGrid services={services} />
    <div className="mb-3 mt-10 flex items-center justify-between"><h2>Your orders</h2>{recent.total > 0 && <Link className="link" href="/orders">View all {recent.total}</Link>}</div>
    {recent.total ? <><ul className="mb-4 flex flex-wrap gap-2">{shown.map((s) => <li key={s}><Link className="btn-quiet" href={`/orders?status=${s}`}>{STATUSES[s]}: {counts[s]}</Link></li>)}</ul>
      <OrderList rows={recent.rows.slice(0, 5)} base="/orders" /></> : <Empty>No orders yet. Choose a service above to start.</Empty>}</>;
}
