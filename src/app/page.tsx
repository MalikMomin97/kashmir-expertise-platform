import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { ServiceArt } from "@/components/service-art";
import { ServiceGrid } from "@/components/service-tiles";
import { tiles } from "@/lib/core/service-list";
import { SECTIONS } from "@/lib/core/types";
import { listServices } from "@/lib/core/services";
import { getSettings } from "@/lib/core/settings";
import { currentUser, getDb } from "@/lib/server";
const STEPS = [["1. Choose", "Pick a service and options"], ["2. Upload", "Add your artwork"], ["3. Approve", "Check the proof"], ["4. Collect", "Pickup or delivery"]];
export default async function Home() {
  const u = await currentUser();
  if (u) redirect(u.role === "customer" ? "/dashboard" : "/admin");
  const db = await getDb(), all = await listServices(db, true), s = await getSettings(db);
  return <div className="overflow-x-clip bg-white"><div className="bg-navy text-white"><header className="mx-auto flex max-w-[84rem] items-center justify-between gap-4 px-4 py-3.5 sm:px-8"><Brand className="text-base sm:text-lg" />
      <nav aria-label="Main" className="hidden gap-7 font-medium md:flex"><a className="hover:text-gold" href="#services">Services</a><a className="hover:text-gold" href="#how">How it works</a><a className="hover:text-gold" href="#visit">Contact</a></nav><Link className="btn" href="/login">Sign in</Link></header></div>
    <main className="mx-auto max-w-[84rem] px-4 sm:px-8">
      <section className="grid items-center gap-10 py-12 lg:grid-cols-[1.1fr_1fr] lg:py-20"><div><h1 className="!text-[2.5rem] !leading-[1.05] sm:!text-[4rem]">Ideas into print. Creativity into reality.</h1><p className="mt-5 max-w-xl text-lg text-mute">Printing, design, online forms and document services from Sonwar, Srinagar.</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link className="btn !min-h-13 !px-7" href="/register">Start your order</Link><a className="btn btn-dark !min-h-13 !px-7" href="#services">Explore services</a></div></div>
        <div aria-hidden className="relative h-72 sm:h-[26rem]"><div className="leaf bottom-0 left-0 h-[82%] w-[64%]" /><div className="absolute right-0 top-0 h-[62%] w-[52%] rounded-r-full border-2 border-sun" /><span className="absolute bottom-3 left-2 size-14 rounded-full bg-navy" /><span className="absolute right-[12%] top-[56%] size-12 rounded-full bg-navy" />
          <span className="float absolute left-[4%] top-[26%] block w-[60%]"><ServiceArt name="Visiting cards" category="Cards" /></span><span className="absolute right-[3%] top-[3%] block w-[44%]"><ServiceArt name="Photo frames" category="Gifts" /></span></div></section>
      {all.length > 0 && <section id="services" className="scroll-mt-6 pb-16"><h2 className="mb-6 !text-3xl">Services</h2><div className="space-y-10">{SECTIONS.map((g) => { const own = tiles(all.filter((s) => s.section === g)); return own.length > 0 && <section key={g}><div className="mb-4 flex items-baseline justify-between gap-3"><h3 className="!text-xl">{g}</h3>{own.length > 4 && <Link className="link whitespace-nowrap" href={`/services?${new URLSearchParams({ group: g })}`}>See all {own.length}</Link>}</div><ServiceGrid services={own.slice(0, 4)} /></section>; })}</div></section>}
      <section id="how" className="scroll-mt-6 pb-16"><h2 className="mb-6 !text-3xl">How ordering works</h2><ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{STEPS.map(([h, t], n) => <li key={h} className={`rounded-xl p-6 pt-14 ${["bg-sage", "bg-navy text-white", "bg-coral", "bg-gold"][n]}`}><h3 className="!text-2xl">{h}</h3><p className="mt-1">{t}</p></li>)}</ol></section>
      <section id="visit" className="mb-14 scroll-mt-6 rounded-xl bg-tint p-6 sm:p-10"><h2 className="!text-3xl">Visit us in Sonwar, Srinagar</h2><p className="mt-3 text-mute">{s.address}</p><p className="mt-6 flex flex-wrap gap-3"><a className="btn btn-dark" href={`tel:${s.phone.replace(/[^+\d]/g, "")}`}>{s.phone}</a><a className="btn btn-dark" href={`mailto:${s.email}`}>{s.email}</a></p></section></main>
    <footer className="bg-navy text-white"><div className="mx-auto flex max-w-[84rem] flex-wrap items-center gap-6 px-4 py-6 sm:px-8"><Brand className="mr-auto text-base" /><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/refunds">Refunds</Link></div></footer></div>;
}
