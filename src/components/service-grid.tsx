import Link from "next/link";
import { startingPrice } from "@/lib/core/pricing";
import { CATEGORIES, type Category, type Service } from "@/lib/core/types";
import { CreditCard, FileText, Gift, Palette, Printer } from "lucide-react";
import { ServiceArt } from "./service-art";
import { Empty, Head } from "./ui";
const ICON = { printing: Printer, design: Palette, cards: CreditCard, gifts: Gift, csc: FileText };
export const ServiceGrid = ({ services }: { services: Service[] }) =>
  <ul className="stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">{services.map((s) => { const I = ICON[s.category]; return <li key={s.id}>
    <Link href={`/order/${s.id}`} className="tile"><span className="slot block"><ServiceArt name={s.name} category={s.category} /></span>
      <I aria-hidden className="absolute right-4 top-4 size-5 max-sm:hidden" />
      <span className="mx-1.5 mt-3 block text-lg font-bold leading-tight">{s.name}</span>{s.description && <span className="mx-1.5 mt-1 line-clamp-2 text-sm text-mute max-sm:hidden">{s.description}</span>}<span className="mx-1.5 mb-1.5 mt-auto block pt-2 text-sm font-semibold">{s.pricing.mode === "quote" ? "Custom quote" : startingPrice(s)}</span></Link></li>; })}</ul>;

/** The catalogue: search, category filters and the grid. */
export function Catalogue({ all, category, q }: { all: Service[]; category?: Category; q?: string }) {
  const find = (q ?? "").trim().toLowerCase(), used = (Object.keys(CATEGORIES) as Category[]).filter((c) => all.some((s) => s.category === c));
  const shown = all.filter((s) => (!category || s.category === category) && (!find || `${s.name} ${s.description}`.toLowerCase().includes(find)));
  return <><Head title={category ? CATEGORIES[category] : "Services"} />
    <div className="mb-7 flex flex-wrap gap-2"><form action="/services" className="flex min-w-0 flex-1 basis-60 gap-2"><input name="q" type="search" defaultValue={q} aria-label="Search services" placeholder="Search services" className="input min-w-0" /><button className="btn-quiet">Search</button></form>
      <nav aria-label="Categories" className="flex flex-wrap gap-2"><Link className="btn-quiet" href="/services" aria-current={category ? undefined : "page"}>All</Link>{used.map((c) => <Link key={c} className="btn-quiet" href={`/${c}`} aria-current={c === category ? "page" : undefined}>{CATEGORIES[c]}</Link>)}</nav></div>
    {shown.length ? <ServiceGrid services={shown} /> : <Empty>{find ? `Nothing matches “${q}”. Try another word, or ask us in Support.` : "Nothing is available here right now."}</Empty>}</>;
}
