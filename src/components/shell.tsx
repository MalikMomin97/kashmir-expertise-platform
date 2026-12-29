"use client";
import { Activity, ChartNoAxesColumn, ChevronLeft, House, LayoutGrid, LifeBuoy, LogOut, Menu, Package, Settings, ShieldCheck, Tags, UserRound, Users, Wallet, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logoutAction } from "@/app/actions";
import { Brand } from "./brand";

const ICONS: Record<string, LucideIcon> = { dashboard: House, admin: House, services: LayoutGrid, orders: Package, wallet: Wallet, support: LifeBuoy, profile: UserRound, customers: Users, reports: ChartNoAxesColumn, staff: ShieldCheck, activity: Activity, settings: Settings, account: UserRound };
const TABS = ["dashboard", "admin", "orders", "wallet", "support"];
const key = (href: string) => href.split("/").pop()!;
const iconFor = (href: string) => (href === "/admin/services" ? Tags : ICONS[key(href)] ?? House);

type Item = { href: string; label: string; group?: string };

/** One frame for customers and staff: a side menu on wide screens that folds down to icons, a top bar and bottom tabs on phones. */
export function Shell({ nav, name, wallet, bell, small: startSmall = false, children }: { nav: Item[]; name: string; wallet?: string; bell?: React.ReactNode; small?: boolean; children: React.ReactNode }) {
  const path = usePathname(), [open, setOpen] = useState(false), [small, setSmall] = useState(startSmall);
  useEffect(() => setOpen(false), [path]);
  // Kept in a cookie so the server draws the menu at the right width straight away.
  const fold = () => { setSmall(!small); document.cookie = `ke-menu=${small ? "wide" : "small"}; path=/; max-age=31536000; samesite=lax`; };
  const best = nav.filter((n) => path === n.href || path.startsWith(n.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
  const tabs = nav.filter((n) => TABS.includes(key(n.href))).slice(0, 4), ordering = path.startsWith("/order/");
  const me = nav.find((n) => ["account", "profile"].includes(key(n.href))), main = nav.filter((n) => n !== me), groups = [...new Set(main.map((n) => n.group))];
  // When folded, names stay for screen readers and show as a tip on hover. This only applies to wide screens.
  const words = small ? "lg:sr-only" : "truncate", tip = (s: string) => (small ? s : undefined);
  const item = `flex min-h-11 w-full items-center gap-3 rounded-lg px-3 font-medium text-white transition-colors duration-200 hover:bg-white/10 aria-[current=page]:bg-gold aria-[current=page]:font-bold aria-[current=page]:text-ink lg:min-h-10 lg:short:min-h-8 ${small ? "lg:justify-center lg:px-0" : ""}`;
  return <div className={`side min-h-dvh ${small ? "small" : ""}`}>
    <aside className="sticky top-0 z-30 bg-navy text-white print:hidden lg:flex lg:h-dvh lg:flex-col">
      <button type="button" onClick={fold} aria-expanded={!small} aria-controls="menu" aria-label={small ? "Expand menu" : "Collapse menu"} title={small ? "Expand menu" : "Collapse menu"} className="absolute -right-3.5 top-[4.1rem] z-10 grid size-7 place-items-center rounded-full border border-line bg-white text-ink shadow transition-colors hover:bg-gold max-lg:hidden"><ChevronLeft aria-hidden className={`size-4 transition-transform duration-200 ${small ? "rotate-180" : ""}`} /></button>
      <div className={`flex items-center justify-between gap-3 px-4 py-3 lg:h-20 lg:shrink-0 lg:gap-0 lg:py-0 ${small ? "lg:justify-center lg:px-0" : "lg:px-6"}`}><Link href={nav[0].href} aria-label="Kashmir Expertise, home" className="min-w-0"><Brand className={`text-[0.9375rem] min-[25rem]:text-lg ${small ? "lg:[&>span]:hidden" : ""}`} /></Link>
        <div className="flex shrink-0 items-center gap-2">{bell}{wallet && <Link href="/wallet" aria-label={`Wallet ${wallet}`} className="rounded-full bg-white/15 px-3 py-1.5 font-semibold lg:hidden">{wallet}</Link>}<button className="grid size-11 place-items-center rounded-full bg-white/10 lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}</button></div></div>
      <div id="menu" className={`${open ? "flex" : "hidden"} max-h-[calc(100dvh-4.25rem)] flex-col justify-between overflow-y-auto overflow-x-hidden px-3.5 pb-4 lg:flex lg:max-h-none lg:min-h-0 lg:flex-1 lg:overflow-hidden lg:pt-3 lg:short:pb-2`}>
        <nav aria-label="Main" className="lg:min-h-0 lg:overflow-y-auto lg:[scrollbar-width:none]">{groups.map((g, i) => <div key={g ?? ""} role={g ? "group" : undefined} aria-label={g} className={i ? `mt-4 lg:short:mt-2 ${small ? "lg:mt-3 lg:border-t lg:border-white/15 lg:pt-3" : ""}` : ""}>
          {g && <p aria-hidden className={`px-3 pb-1 text-xs font-semibold text-white/60 ${small ? "lg:hidden" : ""}`}>{g}</p>}
          <div className="space-y-0.5">{main.filter((n) => n.group === g).map((n) => { const I = iconFor(n.href); return <Link key={n.href} href={n.href} title={tip(n.label)} aria-current={n === best ? "page" : undefined} className={item}><I aria-hidden className="size-5 shrink-0" strokeWidth={1.8} /><span className={words}>{n.label}</span></Link>; })}</div></div>)}</nav>
        <div className="mt-5 shrink-0 space-y-0.5 border-t border-white/15 pt-3 lg:short:mt-2 lg:short:pt-2">{me && <Link href={me.href} title={tip(`${me.label}: ${name}`)} aria-current={me === best ? "page" : undefined} className={`${item} py-1.5 lg:short:py-0.5`}><UserRound aria-hidden className="size-5 shrink-0" strokeWidth={1.8} /><span className={small ? "min-w-0 lg:sr-only" : "min-w-0"}><span className="block leading-tight">{me.label}</span><span className="block truncate text-xs font-normal opacity-75">{name}</span></span></Link>}
          <form action={logoutAction}><button title={tip("Sign out")} className={`${item} !text-gold`}><LogOut aria-hidden className="size-5 shrink-0" strokeWidth={1.8} /><span className={words}>Sign out</span></button></form></div></div>
    </aside>
    <div className="min-w-0">{bell && <div aria-hidden className="sticky top-0 z-20 h-15 border-b border-line bg-white max-lg:hidden print:hidden" />}
    <main className={`w-full min-w-0 max-w-[110rem] p-4 sm:p-7 lg:px-9 lg:py-7 print:p-0 ${tabs.length > 1 || ordering ? "max-lg:pb-28" : ""}`}><div key={path} className="page">{children}</div></main></div>
    {tabs.length > 1 && !ordering && <nav aria-label="Shortcuts" className="fixed inset-x-0 bottom-0 z-20 flex gap-1 bg-navy px-2 pb-[max(.4rem,env(safe-area-inset-bottom))] pt-1.5 print:hidden lg:hidden">{tabs.map((n) => { const I = iconFor(n.href); return <Link key={n.href} href={n.href} aria-current={n === best ? "page" : undefined} className="flex min-h-13 min-w-0 flex-1 flex-col items-center justify-center rounded-lg text-xs font-medium text-white aria-[current=page]:bg-gold aria-[current=page]:font-bold aria-[current=page]:text-ink"><I aria-hidden className="mb-0.5 size-5" strokeWidth={1.8} /><span className="max-w-full truncate">{n.label}</span></Link>; })}</nav>}
  </div>;
}
