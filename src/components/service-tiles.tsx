import Link from "next/link";
import { CreditCard, FileText, Gift, Palette, Printer } from "lucide-react";
import { ServiceArt } from "./service-art";
import type { Tile } from "@/lib/core/service-list";
import { SECTIONS, type Section } from "@/lib/core/types";

/** What each group looks like: a product name the drawings know. */
const LOOK: Record<Section, [string, string]> = { "Printing Service": ["Bill books", "Printing"], "Online Forms": ["Form", "Forms"], "Gift Items": ["Photo frame", "Gifts"], "Designing": ["Logo design", "Design"], "Govt Forms": ["ID card", "Cards"], "Other Services": ["Visiting cards", "Cards"] };
export const GROUPS = "grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6", GROUP = "tile group-tile items-center text-center";
export const groupsOf = (all: { section: Section }[]) => SECTIONS.map((g) => ({ g, n: all.filter((s) => s.section === g).length })).filter((x) => x.n);
export const GroupFace = ({ g, n }: { g: Section; n: number }) => <><span className="slot block w-full"><ServiceArt name={LOOK[g][0]} category={LOOK[g][1]} /></span><span className="mt-2 block font-bold leading-tight">{g}</span><span className="text-sm text-mute">{n} {n === 1 ? "service" : "services"}</span></>;
/** The groups as links to the Services page. */
export const GroupLinks = ({ services }: { services: { section: Section }[] }) =>
  <ul className={GROUPS}>{groupsOf(services).map(({ g, n }) => <li key={g}><Link className={GROUP} href={`/services?${new URLSearchParams({ group: g })}`}><GroupFace g={g} n={n} /></Link></li>)}</ul>;

const ICON = { "Printing Service": Printer, "Online Forms": FileText, "Gift Items": Gift, "Designing": Palette, "Govt Forms": CreditCard, "Other Services": FileText };
/** A long list appears at once; only a short one is animated. */
export const ServiceGrid = ({ services }: { services: Tile[] }) =>
  <ul className={`grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4 ${services.length > 12 ? "" : "stagger"}`}>{services.map((s) => { const I = ICON[s.section]; return <li key={s.id}>
    <Link href={`/order/${s.id}`} prefetch={false} className="tile"><span className="slot block"><ServiceArt name={s.name} category={s.category} /></span>
      <I aria-hidden className="absolute right-4 top-4 size-5 max-sm:hidden" />
      <span className="mx-1.5 mt-3 block break-words text-lg font-bold leading-tight">{s.name}</span>{s.description && <span className="mx-1.5 mt-1 line-clamp-2 text-sm text-mute max-sm:hidden">{s.description}</span>}<span className="mx-1.5 mb-1.5 mt-auto block pt-2 text-sm font-semibold">{s.price}</span></Link></li>; })}</ul>;
