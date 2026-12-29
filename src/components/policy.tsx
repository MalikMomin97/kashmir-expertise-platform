import Link from "next/link";
import { Brand } from "./brand";
import { TERMS_VERSION } from "@/lib/policies";
export function Policy({ title, sections }: { title: string; sections: [string, string[]][] }) {
  return <><header className="sky px-5 pb-20 pt-8 sm:pb-28"><div className="mx-auto max-w-2xl"><Link href="/"><Brand /></Link><h1 className="mt-8">{title}</h1><p className="mt-2 opacity-90">Version {TERMS_VERSION}</p></div></header><main className="mx-auto max-w-2xl px-4 pb-14 pt-4 md:px-0">
    {sections.map(([h, ps]) => <section key={h} className="mt-6"><h2>{h}</h2>{ps.map((p) => <p key={p} className="mt-2">{p}</p>)}</section>)}
    <p className="mt-8 flex gap-4"><Link className="link" href="/terms">Terms</Link><Link className="link" href="/privacy">Privacy</Link><Link className="link" href="/refunds">Refunds</Link></p></main></>;
}
