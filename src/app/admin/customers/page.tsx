import Link from "next/link";
import { Empty, Filters, Head, Pages, one, type SP } from "@/components/ui";
import { listCustomers } from "@/lib/core/orders";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Customers" };
export default async function Page({ searchParams }: SP) {
  await requireStaff("customers");
  const sp = await searchParams, q = one(sp.q), r = await listCustomers(await getDb(), q, Number(one(sp.page)));
  return <><Head title="Customers" /><Filters q={q} placeholder="Name, shop, mobile or email" />{r.rows.length ? <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">{r.rows.map((c) => <li key={c.id}>
    <Link className="grid gap-1 p-4 hover:bg-paper sm:grid-cols-[1fr_auto] sm:items-center" href={`/admin/customers/${c.id}`}><span className="min-w-0"><span className="font-medium">{c.name}</span>{c.shop_name && `, ${c.shop_name}`}<span className="block break-words text-sm text-mute">{c.mobile} · {c.email}</span></span>
      <span>{c.status === "blocked" && <span className="font-medium text-danger">Blocked · </span>}{c.orders} {c.orders === 1 ? "order" : "orders"}</span></Link></li>)}</ul> : <Empty>{q ? "No customers match this search." : "No customers have registered yet."}</Empty>}<Pages page={r.page} pages={r.pages} params={{ q }} /></>;
}
