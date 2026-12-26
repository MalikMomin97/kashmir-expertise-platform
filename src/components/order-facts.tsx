import Link from "next/link";
import type { Invoice } from "@/lib/core/invoices";
import { rupees } from "@/lib/core/pricing";
import { STATUSES, type Order, type Status } from "@/lib/core/types";
import { day, when } from "@/lib/format";
export function OrderFacts({ o, events, invoices, invoiceBase }: { o: Order; events: { status: Status; note: string; created_at: Date; name?: string | null }[]; invoices: Invoice[]; invoiceBase: string }) {
  if (!events.length) return null;
  return <section className="card"><h2>Progress</h2>{o.expected_date && !["completed", "cancelled"].includes(o.status) && <p className="mt-1">Expected by <strong>{day(o.expected_date)}</strong></p>}
    <ol className="mt-3 border-l-2 border-line">{events.map((e, i) => <li key={i} className="relative pb-3 pl-5 last:pb-0"><span aria-hidden className={`absolute -left-[7px] top-1.5 size-3 rounded-full ${i === events.length - 1 ? "bg-pine" : "bg-line"}`} /><span className="font-medium">{STATUSES[e.status]}</span>{e.note && `: ${e.note}`}<span className="block text-sm text-mute">{when(e.created_at)}</span></li>)}</ol>
    {invoices.length > 0 && <p className="mt-4 flex flex-wrap gap-4">{invoices.map((i) => <Link key={i.id} className="link" href={`${invoiceBase}/${i.id}`}>Invoice {i.number} ({rupees(i.total_paise)})</Link>)}</p>}</section>;
}
