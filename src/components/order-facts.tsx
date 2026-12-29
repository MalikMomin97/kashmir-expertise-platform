import Link from "next/link";
import type { Invoice } from "@/lib/core/invoices";
import { rupees } from "@/lib/core/pricing";
import { STATUSES, type Order, type Status } from "@/lib/core/types";
import { day, when } from "@/lib/format";
export function OrderFacts({ o, events, invoices, invoiceBase }: { o: Order; events: { status: Status; note: string; created_at: Date; name?: string | null }[]; invoices: Invoice[]; invoiceBase: string }) {
  if (!events.length) return null;
  const seen = new Set(events.map((e) => e.status)), path: Status[] = ["received", "in_progress", "ready", "completed"], now = path.findLastIndex((s) => seen.has(s));
  const ahead = o.status === "cancelled" ? [] : path.slice(now + 1);
  return <section className="card"><h2>Progress</h2>{o.expected_date && !["completed", "cancelled"].includes(o.status) && <p className="mt-1">Expected by <strong>{day(o.expected_date)}</strong></p>}
    <ol className="mt-4">{events.map((e, i) => { const last = i === events.length - 1; return <li key={i} className={`border-l-3 pb-4.5 pl-4.5 ${last && ahead.length ? "border-line" : "border-mint"}`}><span className={`font-semibold ${last && ahead.length ? "text-pine" : ""}`}>{STATUSES[e.status]}</span>{e.note && `: ${e.note}`}<span className="block text-mute">{when(e.created_at)}</span></li>; })}
      {ahead.map((s) => <li key={s} className="border-l-3 border-line pb-4.5 pl-4.5 text-mute last:pb-0">{STATUSES[s]}</li>)}</ol>
    {invoices.length > 0 && <p className="mt-4 flex flex-wrap gap-4">{invoices.map((i) => <Link key={i.id} className="btn-quiet" href={`${invoiceBase}/${i.id}`}>Invoice {i.number} ({rupees(i.total_paise)})</Link>)}</p>}</section>;
}
