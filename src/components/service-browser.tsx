"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ServiceArt } from "./service-art";
import { ServiceGrid } from "./service-tiles";
import { categoriesOf, filterServices, startAt, type Tile } from "@/lib/core/service-list";
import { SECTIONS, type Section } from "@/lib/core/types";

/** What each group looks like: a product name the drawings know. */
const LOOK: Record<Section, [string, string]> = { "Printing Service": ["Bill books", "Printing"], "Online Forms": ["Form", "Forms"], "Gift Items": ["Photo frame", "Gifts"], "Designing": ["Logo design", "Design"], "Govt Forms": ["ID card", "Cards"], "Other Services": ["Visiting cards", "Cards"] };
type Pick = ReturnType<typeof startAt>;
/** The six groups with a category filter and search. Filters at once, and keeps the choice in the address so “back” returns to it.
 *  `quiet` shows only the groups until something is chosen. */
export function ServiceBrowser({ services, quiet = false }: { services: Tile[]; quiet?: boolean }) {
  const at = useSearchParams(), [f, setF] = useState<Pick>(() => startAt(at.get("group") ?? "", at.get("category") ?? "", at.get("q") ?? ""));
  const go = (next: Pick) => {
    setF(next);
    const p = new URLSearchParams(Object.entries(next).filter(([, v]) => v.trim()));
    window.history.replaceState(null, "", `${window.location.pathname}${p.size ? `?${p}` : ""}`);
  };
  const groups = SECTIONS.filter((g) => services.some((s) => s.section === g)), inGroup = f.group ? services.filter((s) => s.section === f.group) : services;
  const shown = filterServices(services, f), chosen = !!(f.group || f.category || f.q.trim());
  return <>
    <div role="group" aria-label="Kind of service" className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">{groups.map((g) => <button key={g} type="button" aria-pressed={f.group === g} className="tile group-tile items-center text-center" onClick={() => go({ ...f, group: f.group === g ? "" : g, category: "" })}>
      <span className="slot block w-full"><ServiceArt name={LOOK[g][0]} category={LOOK[g][1]} /></span><span className="mt-2 block font-bold leading-tight">{g}</span><span className="text-sm text-mute">{services.filter((s) => s.section === g).length} services</span></button>)}</div>
    <div className="mb-6 flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1 basis-60"><label className="label" htmlFor="sb-category">Category</label><select id="sb-category" className="input" value={f.category} onChange={(e) => go({ ...f, category: e.target.value })}><option value="">All categories{f.group && ` in ${f.group}`}</option>{categoriesOf(inGroup).map((c) => <option key={c}>{c}</option>)}</select></div>
      <div className="min-w-0 flex-1 basis-60"><label className="label" htmlFor="sb-q">Search</label><input id="sb-q" type="search" className="input" maxLength={100} placeholder="Search services" value={f.q} onChange={(e) => go({ ...f, q: e.target.value })} /></div>
      {chosen && <button type="button" className="btn-quiet" onClick={() => go({ group: "", category: "", q: "" })}>Clear</button>}</div>
    {chosen ? <><p role="status" className="mb-3 text-sm text-mute">{shown.length} {shown.length === 1 ? "service" : "services"}</p>{shown.length ? <ServiceGrid services={shown} /> : <p className="card py-12 text-center text-mute">Nothing matches. Try another word or category, or ask us in Support.</p>}</>
      : !quiet && <div className="space-y-10">{groups.map((g) => { const own = services.filter((s) => s.section === g); return <section key={g}><div className="mb-4 flex items-baseline justify-between gap-3"><h2>{g}</h2>{own.length > 4 && <button type="button" className="link whitespace-nowrap" onClick={() => { go({ group: g, category: "", q: "" }); window.scrollTo({ top: 0 }); }}>See all {own.length}</button>}</div><ServiceGrid services={own.slice(0, 4)} /></section>; })}</div>}</>;
}
