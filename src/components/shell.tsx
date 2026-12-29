"use client";
import { Activity, CalendarDays, ChartNoAxesColumn, House, LayoutGrid, LifeBuoy, LogOut, Menu, Package, Settings, ShieldCheck, Tags, UserRound, Users, Wallet, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logoutAction } from "@/app/actions";
import { Brand } from "./brand";

const ICONS: Record<string, LucideIcon> = { dashboard: House, admin: House, services: LayoutGrid, orders: Package, wallet: Wallet, visits: CalendarDays, support: LifeBuoy, profile: UserRound, customers: Users, reports: ChartNoAxesColumn, staff: ShieldCheck, activity: Activity, settings: Settings, account: UserRound };
const TABS = ["dashboard", "admin", "orders", "wallet", "support"];
const key = (href: string) => href.split("/").pop()!;
const iconFor = (href: string) => (href === "/admin/services" ? Tags : ICONS[key(href)] ?? House);

/** One frame for customers and staff: a dark side menu on wide screens, a top bar and bottom tabs on phones. */
export function Shell({ nav, name, wallet, bell, children }: { nav: { href: string; label: string }[]; name: string; wallet?: string; bell?: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname(), [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const best = nav.filter((n) => path === n.href || path.startsWith(n.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
  const tabs = nav.filter((n) => TABS.includes(key(n.href))).slice(0, 4), ordering = path.startsWith("/order/");
  const item = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 font-medium text-white transition-colors duration-200 hover:bg-white/10 aria-[current=page]:bg-gold aria-[current=page]:font-bold aria-[current=page]:text-ink";
  return <div className="side min-h-dvh">
    <aside className="sticky top-0 z-30 bg-navy text-white print:hidden lg:flex lg:h-dvh lg:flex-col">
      <div className="flex items-center justify-between gap-3 px-4 py-3 lg:gap-0 lg:px-6 lg:pb-5 lg:pt-6"><Link href={nav[0].href} aria-label="Kashmir Expertise, home" className="min-w-0"><Brand className="text-[0.9375rem] min-[25rem]:text-lg" /></Link>
        <div className="flex shrink-0 items-center gap-2">{bell}{wallet && <Link href="/wallet" aria-label={`Wallet ${wallet}`} className="rounded-full bg-white/15 px-3 py-1.5 font-semibold lg:hidden">{wallet}</Link>}<button className="grid size-11 place-items-center rounded-full bg-white/10 lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}</button></div></div>
      <div id="menu" className={`${open ? "flex" : "hidden"} max-h-[calc(100dvh-4.25rem)] flex-col justify-between overflow-y-auto px-3.5 pb-4 lg:flex lg:max-h-none lg:flex-1`}>
        <nav aria-label="Main" className="space-y-1">{nav.map((n) => { const I = iconFor(n.href); return <Link key={n.href} href={n.href} aria-current={n === best ? "page" : undefined} className={item}><I aria-hidden className="size-5 shrink-0" strokeWidth={1.8} /><span>{n.label}</span></Link>; })}</nav>
        <div className="mt-5 border-t border-white/15 pt-3"><p className="truncate px-3 pb-1 text-sm text-white/75">{name}</p><form action={logoutAction}><button className={`${item} !text-gold`}><LogOut aria-hidden className="size-5 shrink-0" strokeWidth={1.8} /><span>Sign out</span></button></form></div></div>
    </aside>
    <div className="min-w-0">{bell && <div aria-hidden className="sticky top-0 z-20 h-15 border-b border-line bg-white max-lg:hidden print:hidden" />}
    <main className={`w-full min-w-0 max-w-[110rem] p-4 sm:p-7 lg:px-9 lg:py-7 print:p-0 ${tabs.length > 1 || ordering ? "max-lg:pb-28" : ""}`}><div key={path} className="page">{children}</div></main></div>
    {tabs.length > 1 && !ordering && <nav aria-label="Shortcuts" className="fixed inset-x-0 bottom-0 z-20 flex gap-1 bg-navy px-2 pb-[max(.4rem,env(safe-area-inset-bottom))] pt-1.5 print:hidden lg:hidden">{tabs.map((n) => { const I = iconFor(n.href); return <Link key={n.href} href={n.href} aria-current={n === best ? "page" : undefined} className="flex min-h-13 min-w-0 flex-1 flex-col items-center justify-center rounded-lg text-xs font-medium text-white aria-[current=page]:bg-gold aria-[current=page]:font-bold aria-[current=page]:text-ink"><I aria-hidden className="mb-0.5 size-5" strokeWidth={1.8} /><span className="max-w-full truncate">{n.label}</span></Link>; })}</nav>}
  </div>;
}
