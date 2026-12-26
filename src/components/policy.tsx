import Link from "next/link";
import { TERMS_VERSION } from "@/lib/policies";
export function Policy({ title, sections }: { title: string; sections: [string, string[]][] }) {
  return <main className="mx-auto max-w-2xl px-4 py-10"><p className="mb-4"><Link className="link" href="/">Kashmir Expertise</Link></p><h1>{title}</h1><p className="mt-1 text-mute">Version {TERMS_VERSION}</p>
    {sections.map(([h, ps]) => <section key={h} className="mt-6"><h2>{h}</h2>{ps.map((p) => <p key={p} className="mt-2">{p}</p>)}</section>)}
    <p className="mt-8 flex gap-4"><Link className="link" href="/terms">Terms</Link><Link className="link" href="/privacy">Privacy</Link><Link className="link" href="/refunds">Refunds</Link></p></main>;
}
