import { Mail, Phone } from "lucide-react";
import Link from "next/link";
import { Empty, Filters, Head, Pages, one, type SP } from "@/components/ui";
import { listCustomers } from "@/lib/core/orders";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Customers" };
export default async function Page({ searchParams }: SP) {
  await requireStaff("customers");
  const sp = await searchParams, q = one(sp.q), r = await listCustomers(await getDb(), q, Number(one(sp.page)));
  return <><Head title="Customers" /><Filters q={q} placeholder="Name, shop, mobile or email" />{r.rows.length ? <ul className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{r.rows.map((c, n) => <li key={c.id} className="card flex flex-col items-center text-center">
    <span className={`rounded-full px-4 py-1 text-sm font-semibold ${c.status === "blocked" ? "bg-[#ffc9c3]" : c.orders ? "bg-butter" : "bg-fog"}`}>{c.status === "blocked" ? "Blocked" : `${c.orders} ${c.orders === 1 ? "order" : "orders"}`}</span>
    <span aria-hidden className={`my-4 grid size-20 place-items-center rounded-full text-2xl font-bold ${["bg-gold", "bg-sage", "bg-navy text-white", "bg-coral"][n % 4]}`}>{c.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span>
    <h2 className="!text-lg">{c.name}</h2>{c.shop_name && <p>{c.shop_name}</p>}<p className="max-w-full break-words text-sm text-mute">{c.email}</p><p className="text-sm text-mute">{c.mobile}</p>
    <div className="mt-auto flex items-center gap-2 pt-5"><a className="btn-icon !size-11" href={`mailto:${c.email}`} aria-label={`Email ${c.name}`}><Mail aria-hidden className="size-4.5" /></a><a className="btn-icon !size-11" href={`tel:${c.mobile}`} aria-label={`Call ${c.name}`}><Phone aria-hidden className="size-4.5" /></a><Link className="btn-quiet" href={`/admin/customers/${c.id}`} aria-label={`Open ${c.name}`}>Open</Link></div></li>)}</ul> : <Empty>{q ? "No customers match this search." : "No customers have registered yet."}</Empty>}<Pages page={r.page} pages={r.pages} params={{ q }} /></>;
}
