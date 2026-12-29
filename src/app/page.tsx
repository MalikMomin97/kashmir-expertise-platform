import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { ServiceArt } from "@/components/service-art";
import { startingPrice } from "@/lib/core/pricing";
import { listServices } from "@/lib/core/services";
import { getSettings } from "@/lib/core/settings";
import { currentUser, getDb } from "@/lib/server";
const STEPS = [["1. Choose", "Pick a service and options"], ["2. Upload", "Add your artwork"], ["3. Approve", "Check the proof"], ["4. Collect", "Pickup or delivery"]];
export default async function Home() {
  const u = await currentUser();
  if (u) redirect(u.role === "customer" ? "/dashboard" : "/admin");
  const db = await getDb(), all = await listServices(db, true), top = all.slice(0, 3), s = await getSettings(db), csc = all.some((x) => x.category === "csc");
  return <div className="bg-white"><div className="p-2 sm:p-4"><section className="sky rounded-[28px] pb-44 sm:pb-56"><header className="mx-auto flex max-w-[84rem] items-center justify-between gap-4 px-4 py-4 sm:px-8"><Brand className="text-base sm:text-lg" />
      <nav aria-label="Main" className="hidden gap-7 md:flex"><a href="#services">Services</a><a href="#how">How it works</a><a href="#visit">Contact</a></nav>
      <div className="flex gap-2.5"><Link className="btn btn-white" href="/login">Sign in</Link></div></header>
      <div className="mx-auto max-w-[60rem] px-5 pt-12 text-center sm:pt-20"><h1 className="!text-[2.5rem] !leading-[1.05] sm:!text-[4.25rem]">Ideas into print. Creativity into reality.</h1><p className="mx-auto mt-5 max-w-xl text-lg">Printing, design, cards{csc ? ", gifts and CSC services" : " and gifts"} from Sonwar, Srinagar.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3"><Link className="btn btn-gold !px-7" href="/register">Start your order</Link><a className="btn btn-white !px-7" href="#services">Explore services</a></div></div></section></div>
    <main className="mx-auto max-w-[84rem] space-y-14 px-4 pb-14 sm:px-8">
      {top.length > 0 && <section id="services" className="relative z-10 -mt-36 scroll-mt-6 sm:-mt-44"><h2 className="sr-only">Popular services</h2>
        <ul className="grid gap-4 md:grid-cols-3">{top.map((x) => <li key={x.id}><Link className="tile" href={`/order/${x.id}`}><span className="slot block"><ServiceArt name={x.name} category={x.category} /></span><span className="flex items-end justify-between gap-3 px-2 pb-2 pt-4"><span><span className="block font-display text-xl font-semibold leading-tight">{x.name}</span><span className="text-mute">{startingPrice(x)}</span></span><ArrowRight aria-hidden className="mb-1 size-5 shrink-0 text-pine" /></span></Link></li>)}</ul>
        {all.length > 3 && <p className="mt-6 text-center text-mute">Also: {all.slice(3).map((x) => x.name).join(", ")}.</p>}</section>}
      <section id="how" className="scroll-mt-6"><h2 className="mb-6 !text-3xl">How ordering works</h2><ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{STEPS.map(([h, t], n) => <li key={h} className="card"><span aria-hidden className="mb-8 flex gap-[3px]">{STEPS.map((_, k) => <span key={k} className={`h-3.5 w-1 rounded-full ${k <= n ? "bg-mint" : "bg-line"}`} />)}</span><h3 className="!text-xl">{h}</h3><p className="mt-1 text-mute">{t}</p></li>)}</ol></section>
      <section id="visit" className="rounded-[28px] bg-navy px-6 py-10 text-white sm:px-10"><h2 className="!text-3xl">Visit us in Sonwar, Srinagar</h2><p className="mt-3 text-white/80">{s.address}</p><p className="mt-6 flex flex-wrap gap-3"><a className="btn btn-white" href={`tel:${s.phone.replace(/[^+\d]/g, "")}`}>{s.phone}</a><a className="btn btn-white" href={`mailto:${s.email}`}>{s.email}</a></p></section></main>
    <footer className="mx-auto flex max-w-[84rem] flex-wrap gap-6 border-t border-line px-4 py-6 text-mute sm:px-8"><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/refunds">Refunds</Link></footer></div>;
}
