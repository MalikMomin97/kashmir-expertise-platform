import Link from "next/link";
import { CreditCard, FileText, Gift, Palette, Printer } from "lucide-react";
import { ServiceArt } from "./service-art";
import type { Tile } from "@/lib/core/service-list";
const ICON = { "Printing Service": Printer, "Online Forms": FileText, "Gift Items": Gift, "Designing": Palette, "Govt Forms": CreditCard, "Other Services": FileText };
/** A long list appears at once; only a short one is animated. */
export const ServiceGrid = ({ services }: { services: Tile[] }) =>
  <ul className={`grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4 ${services.length > 12 ? "" : "stagger"}`}>{services.map((s) => { const I = ICON[s.section]; return <li key={s.id}>
    <Link href={`/order/${s.id}`} prefetch={false} className="tile"><span className="slot block"><ServiceArt name={s.name} category={s.category} /></span>
      <I aria-hidden className="absolute right-4 top-4 size-5 max-sm:hidden" />
      <span className="mx-1.5 mt-3 block break-words text-lg font-bold leading-tight">{s.name}</span>{s.description && <span className="mx-1.5 mt-1 line-clamp-2 text-sm text-mute max-sm:hidden">{s.description}</span>}<span className="mx-1.5 mb-1.5 mt-auto block pt-2 text-sm font-semibold">{s.price}</span></Link></li>; })}</ul>;
