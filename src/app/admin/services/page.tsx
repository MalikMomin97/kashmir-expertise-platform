import Link from "next/link";
import { ServiceButtons } from "@/components/service-buttons";
import { Empty, Head, Notice, one, type SP } from "@/components/ui";
import { VisibleToggle } from "@/components/visible-toggle";
import { rupees } from "@/lib/core/pricing";
import { listServices } from "@/lib/core/services";
import { CATEGORIES } from "@/lib/core/types";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Services and prices" };
export default async function Page({ searchParams }: SP) {
  await requireStaff("services");
  const sp = await searchParams, services = await listServices(await getDb(), false);
  return <><Head title="Services and prices"><Link className="btn btn-gold" href="/admin/services/new">Add service</Link></Head>
    {one(sp.saved) && <Notice>Service saved. Customers see the change now.</Notice>}{one(sp.deleted) && <Notice>Service deleted.</Notice>}
    <p className="mb-4 text-mute">Customers and shops pay the same price.</p>
    {services.length ? <div className="card"><table className="grid-table max-md:block max-md:[&_tbody]:block"><thead className="max-md:hidden"><tr><th>Service</th><th>Pricing</th><th>Base price</th><th>Visible</th><th><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{services.map((s) => { const p = s.pricing; return <tr key={s.id} className="max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-4 max-md:border-b max-md:border-line max-md:py-3 max-md:last:border-0 max-md:[&>td]:border-0 max-md:[&>td]:p-0">
        <td className="max-md:w-full"><span className="font-semibold md:font-normal">{s.name}</span><span className="block text-sm text-mute">{CATEGORIES[s.category]}</span></td><td>{p.mode === "quote" ? "Quote" : p.mode === "area" ? "Per sq ft" : `Per ${p.unitLabel}`}</td><td className="tabular-nums">{p.mode === "quote" ? "Custom" : rupees(p.basePaise)}</td>
        <td><VisibleToggle key={String(s.active)} id={s.id} name={s.name} active={s.active} /></td><td className="max-md:w-full"><ServiceButtons id={s.id} name={s.name} /></td></tr>; })}</tbody></table></div> : <Empty>No services yet. Add your first one.</Empty>}</>;
}
