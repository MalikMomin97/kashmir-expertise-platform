import Link from "next/link";
import { startingPrice } from "@/lib/core/pricing";
import { categoriesOf, filterServices } from "@/lib/core/service-list";
import type { Service } from "@/lib/core/types";
import { CreditCard, FileText, Gift, Palette, Printer } from "lucide-react";
import { ServiceArt } from "./service-art";
import { Empty, Head } from "./ui";
const ICON = [[/design|media/i, Palette], [/gift|frame/i, Gift], [/print|photocopy/i, Printer], [/^cards$/i, CreditCard]] as const;
const see = (category: string) => `/services?${new URLSearchParams({ category })}`;
export const ServiceGrid = ({ services }: { services: Service[] }) =>
  <ul className="stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">{services.map((s) => { const I = ICON.find(([r]) => r.test(s.category))?.[1] ?? FileText; return <li key={s.id}>
    <Link href={`/order/${s.id}`} className="tile"><span className="slot block"><ServiceArt name={s.name} category={s.category} /></span>
      <I aria-hidden className="absolute right-4 top-4 size-5 max-sm:hidden" />
      <span className="mx-1.5 mt-3 block break-words text-lg font-bold leading-tight">{s.name}</span>{s.description && <span className="mx-1.5 mt-1 line-clamp-2 text-sm text-mute max-sm:hidden">{s.description}</span>}<span className="mx-1.5 mb-1.5 mt-auto block pt-2 text-sm font-semibold">{startingPrice(s)}</span></Link></li>; })}</ul>;

/** A few services from each category, so a long list stays easy to look through. */
export const ServiceGroups = ({ services, each = 4 }: { services: Service[]; each?: number }) => <div className="space-y-10">{categoriesOf(services).map((c) => { const own = services.filter((s) => s.category === c);
  return <section key={c}><div className="mb-4 flex items-baseline justify-between gap-3"><h3 className="!text-xl">{c}</h3>{own.length > each && <Link className="link whitespace-nowrap" href={see(c)}>See all {own.length}</Link>}</div><ServiceGrid services={own.slice(0, each)} /></section>; })}</div>;

/** The catalogue: search, category filters and the services. */
export function Catalogue({ all, category, q }: { all: Service[]; category?: string; q?: string }) {
  const shown = filterServices(all, { q, category }), narrowed = !!(category || q?.trim());
  return <><Head title={category || "Services"} />
    <form action="/services" className="mb-4 flex max-w-xl gap-2"><input name="q" type="search" defaultValue={q} aria-label="Search all services" placeholder="Search all services" className="input min-w-0" /><button className="btn-quiet">Search</button></form>
    <nav aria-label="Categories" className="mb-7 flex gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:overflow-visible"><Link className="btn-quiet shrink-0" href="/services" aria-current={narrowed ? undefined : "page"}>All</Link>{categoriesOf(all).map((c) => <Link key={c} className="btn-quiet shrink-0" href={see(c)} aria-current={c === category ? "page" : undefined}>{c}</Link>)}</nav>
    {!shown.length ? <Empty>{q?.trim() ? `Nothing matches “${q}”. Try another word, or ask us in Support.` : "Nothing is available here right now."}</Empty> : narrowed ? <ServiceGrid services={shown} /> : <ServiceGroups services={shown} />}</>;
}
