"use client";
import { Activity, CalendarDays, ChartNoAxesColumn, ChevronLeft, ChevronRight, House, LayoutGrid, LifeBuoy, LogOut, Menu, Package, Settings, ShieldCheck, Tags, UserRound, Users, Wallet, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logoutAction } from "@/app/actions";
import { Brand } from "./brand";

const ICONS: Record<string, LucideIcon> = { dashboard: House, admin: House, services: LayoutGrid, orders: Package, wallet: Wallet, visits: CalendarDays, support: LifeBuoy, profile: UserRound, customers: Users, reports: ChartNoAxesColumn, staff: ShieldCheck, activity: Activity, settings: Settings, account: UserRound };
const TABS = ["dashboard", "admin", "orders", "wallet", "support"], SMALL = "ke-small-menu";
const key = (href: string) => href.split("/").pop()!;
const iconFor = (href: string) => (href === "/admin/services" ? Tags : ICONS[key(href)] ?? House);

/** One frame for customers and staff: a dark side menu on wide screens, a top bar and bottom tabs on phones. */
export function Shell({ nav, name, wallet, children }: { nav: { href: string; label: string }[]; name: string; wallet?: string; children: React.ReactNode }) {
  const path = usePathname(), [open, setOpen] = useState(false), [small, setSmall] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => setSmall(localStorage.getItem(SMALL) === "1"), []);
  const best = nav.filter((n) => path === n.href || path.startsWith(n.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
  const tabs = nav.filter((n) => TABS.includes(key(n.href))).slice(0, 4), ordering = path.startsWith("/order/");
  const resize = () => { localStorage.setItem(SMALL, small ? "0" : "1"); setSmall(!small); };
  const item = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-white/75 transition-colors hover:bg-white/10 hover:text-white aria-[current=page]:bg-white/15 aria-[current=page]:font-semibold aria-[current=page]:text-white";
  return <div className="side min-h-dvh lg:bg-white" data-small={small || undefined}>
    <aside className="sticky top-0 z-30 bg-navy text-white print:hidden lg:flex lg:h-dvh lg:flex-col">
      <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-6 lg:pb-5 lg:pt-6"><Link href={nav[0].href} aria-label="Kashmir Expertise, home" className="min-w-0"><Brand className="text-[0.9375rem] min-[25rem]:text-lg" /></Link>
        <div className="flex shrink-0 items-center gap-2 lg:hidden">{wallet && <Link href="/wallet" aria-label={`Wallet ${wallet}`} className="rounded-full bg-white/15 px-3 py-1.5 font-semibold">{wallet}</Link>}<button className="grid size-11 place-items-center rounded-full bg-white/10" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}</button></div></div>
      <button className="absolute -right-3.5 top-7 hidden size-7 place-items-center rounded-full border-2 border-white bg-navy text-white lg:grid" onClick={resize} aria-label={small ? "Show menu names" : "Shrink menu to icons"}>{small ? <ChevronRight aria-hidden className="size-4" /> : <ChevronLeft aria-hidden className="size-4" />}</button>
      <div id="menu" className={`rail ${open ? "flex" : "hidden"} max-h-[calc(100dvh-4.25rem)] flex-col justify-between overflow-y-auto px-3.5 pb-4 lg:flex lg:max-h-none lg:flex-1`}>
        <nav aria-label="Main" className="space-y-1">{nav.map((n) => { const I = iconFor(n.href); return <Link key={n.href} href={n.href} title={small ? n.label : undefined} aria-label={n.label} aria-current={n === best ? "page" : undefined} className={item}><I aria-hidden className="size-5 shrink-0" strokeWidth={1.8} /><span className="words">{n.label}</span></Link>; })}</nav>
        <div className="mt-5 border-t border-white/15 pt-3"><p className="words truncate px-3 pb-1 text-sm text-white/75">{name}</p><form action={logoutAction}><button className={item} title={small ? "Sign out" : undefined} aria-label="Sign out"><LogOut aria-hidden className="size-5 shrink-0" strokeWidth={1.8} /><span className="words">Sign out</span></button></form></div></div>
    </aside>
    <main className={`mx-auto w-full min-w-0 max-w-[88rem] p-4 sm:p-7 lg:px-9 lg:py-7 print:p-0 ${tabs.length > 1 || ordering ? "max-lg:pb-28" : ""}`}><div key={path} className="page">{children}</div></main>
    {tabs.length > 1 && !ordering && <nav aria-label="Shortcuts" className="fixed inset-x-3 bottom-3 z-20 flex rounded-[22px] border border-line bg-white/95 p-1.5 shadow-[0_18px_40px_-14px_rgb(0_55_153/.45)] backdrop-blur print:hidden lg:hidden">{tabs.map((n) => { const I = iconFor(n.href); return <Link key={n.href} href={n.href} aria-current={n === best ? "page" : undefined} className="flex min-h-13 min-w-0 flex-1 flex-col items-center justify-center rounded-2xl text-xs font-medium text-mute aria-[current=page]:bg-tint aria-[current=page]:font-semibold aria-[current=page]:text-pine-dark"><I aria-hidden className="mb-0.5 size-5" strokeWidth={1.8} /><span className="max-w-full truncate">{n.label}</span></Link>; })}</nav>}
  </div>;
}
