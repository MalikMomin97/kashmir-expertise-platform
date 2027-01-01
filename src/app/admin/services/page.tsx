import Link from "next/link";
import { ServiceButtons } from "@/components/service-buttons";
import { Empty, Head, Notice, Pages, one, type SP } from "@/components/ui";
import { VisibleToggle } from "@/components/visible-toggle";
import { rupees } from "@/lib/core/pricing";
import { categoriesOf, filterServices, listQuery } from "@/lib/core/service-list";
import { SECTIONS } from "@/lib/core/types";
import { listServices } from "@/lib/core/services";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Services and prices" };
const SIZE = 30;
export default async function Page({ searchParams }: SP) {
  await requireStaff("services");
  const sp = await searchParams, all = await listServices(await getDb(), false), f = { q: one(sp.q)?.slice(0, 100), group: one(sp.group), category: one(sp.category), price: one(sp.price) };
  const found = filterServices(all, f), pages = Math.max(1, Math.ceil(found.length / SIZE)), page = Math.min(pages, Math.max(1, Math.floor(Number(one(sp.page)) || 1))), rows = found.slice((page - 1) * SIZE, page * SIZE);
  const back = listQuery(new URLSearchParams(Object.entries({ ...f, page: page > 1 ? String(page) : "" }).filter((e): e is [string, string] => !!e[1])).toString()).toString(), missing = all.filter((s) => s.pricing.mode === "quote").length;
  return <><Head title="Services and prices"><Link className="btn" href="/admin/services/new">Add service</Link></Head>
    {one(sp.saved) && <Notice>Service saved. Customers see the change now.</Notice>}{one(sp.deleted) && <Notice>Service deleted.</Notice>}
    <p className="mb-4 text-mute">{all.length} services. {missing > 0 && <>{missing} have no amount yet, so customers ask for a price first. <Link className="link" href="/admin/services?price=none">Show them</Link></>}</p>
    <form className="mb-4 flex flex-wrap items-end gap-3"><div className="min-w-0 flex-1 basis-52"><label className="label" htmlFor="q">Search</label><input id="q" name="q" type="search" className="input" defaultValue={f.q} placeholder="Name or service ID" /></div>
      <div className="min-w-0 basis-44"><label className="label" htmlFor="group">Group</label><select id="group" name="group" className="input" defaultValue={f.group ?? ""}><option value="">All groups</option>{SECTIONS.map((g) => <option key={g}>{g}</option>)}</select></div>
      <div className="min-w-0 basis-60"><label className="label" htmlFor="category">Category</label><select id="category" name="category" className="input" defaultValue={f.category ?? ""}><option value="">All categories</option>{categoriesOf(all).map((c) => <option key={c}>{c}</option>)}</select></div>
      <div><label className="label" htmlFor="price">Amount</label><select id="price" name="price" className="input" defaultValue={f.price ?? ""}><option value="">All</option><option value="none">No amount yet</option><option value="set">Amount set</option></select></div><button className="btn-quiet">Show</button></form>
    {rows.length ? <div className="card"><table className="grid-table max-md:block max-md:[&_tbody]:block"><thead className="max-md:hidden"><tr><th>Service</th><th>Amount</th><th>Visible</th><th><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{rows.map((s) => { const p = s.pricing; return <tr key={s.id} className="max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-4 max-md:border-b max-md:border-line max-md:py-3 max-md:last:border-0 max-md:[&>td]:border-0 max-md:[&>td]:p-0">
        <td className="max-md:w-full"><span className="font-semibold md:font-normal">{s.name}</span><span className="block text-sm text-mute">{s.code && `${s.code} · `}{s.section} · {s.category}</span></td><td>{p.mode === "quote" ? <span className="text-saffron">No amount yet</span> : <><span className="tabular-nums">{rupees(p.basePaise)}</span><span className="block text-sm text-mute">per {p.mode === "area" ? "sq ft" : p.unitLabel}</span></>}</td>
        <td><VisibleToggle key={String(s.active)} id={s.id} name={s.name} active={s.active} /></td><td className="max-md:w-full"><ServiceButtons id={s.id} name={s.name} back={back} /></td></tr>; })}</tbody></table></div> : <Empty>{all.length ? "No services match. Try another word or category." : "No services yet. Add your first one."}</Empty>}
    <Pages page={page} pages={pages} params={f} /></>;
}
