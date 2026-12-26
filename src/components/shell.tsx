"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logoutAction } from "@/app/actions";
export function Shell({ nav, name, wallet, children }: { nav: { href: string; label: string }[]; name: string; wallet?: string; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const best = nav.filter((n) => path === n.href || path.startsWith(n.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
  return <div className="print:!block lg:grid lg:min-h-dvh lg:grid-cols-[15rem_1fr]">
    <aside className="bg-pine-dark text-white print:hidden">
      <div className="flex items-center justify-between p-4 lg:p-5">
        <Link href="/" className="text-lg font-semibold">Kashmir Expertise</Link>
        <button className="min-h-11 rounded-lg border border-white/40 px-3 lg:hidden" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? "Close" : "Menu"}</button>
      </div>
      <div id="menu" className={`${open ? "block" : "hidden"} px-3 pb-4 lg:sticky lg:top-0 lg:block`}>
        <nav aria-label="Main">{nav.map((n) => <Link key={n.href} href={n.href} aria-current={n === best ? "page" : undefined}
          className={`mb-1 flex min-h-11 items-center rounded-lg px-3 ${n === best ? "bg-white font-medium text-pine-dark" : "hover:bg-white/10"}`}>{n.label}</Link>)}</nav>
        <div className="mt-4 border-t border-white/20 px-3 pt-4"><p className="truncate">{name}</p>{wallet && <p className="tabular-nums">Wallet: {wallet}</p>}
          <form action={logoutAction}><button className="min-h-11 underline underline-offset-2">Sign out</button></form></div>
      </div>
    </aside>
    <main className="mx-auto w-full min-w-0 max-w-6xl p-4 sm:p-8">{children}</main>
  </div>;
}
