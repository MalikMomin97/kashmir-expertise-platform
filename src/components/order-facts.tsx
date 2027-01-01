import Link from "next/link";
import type { Invoice } from "@/lib/core/invoices";
import { rupees } from "@/lib/core/pricing";
import type { OrderEvent } from "@/lib/core/workflow";
import { STATUSES, type Order, type Status } from "@/lib/core/types";
import { day, when } from "@/lib/format";
/** `staff` adds who did each step. */
export function OrderFacts({ o, events, invoices, invoiceBase, staff = false }: { o: Order; events: OrderEvent[]; invoices: Invoice[]; invoiceBase: string; staff?: boolean }) {
  if (!events.length) return null;
  const seen = new Set(events.map((e) => e.status)), path: Status[] = ["received", "in_progress", "ready", "completed"], now = path.findLastIndex((s) => seen.has(s));
  const latest = events.findLastIndex((e) => e.status !== "opened"), opened = events.find((e) => e.status === "opened"), finished = events.findLast((e) => e.status === "completed");
  const person = (label: string, e: OrderEvent | undefined, none: string) => <div className="rounded-lg bg-tint p-3.5"><dt className="text-sm text-mute">{label}</dt><dd className="break-words font-bold">{e ? e.name ?? "Unknown" : none}{e && <span className="block text-sm font-normal text-mute">{when(e.created_at)}</span>}</dd></div>;
  const ahead = o.status === "cancelled" ? [] : path.slice(now + 1);
  return <section className="card"><h2>{staff ? "History" : "Progress"}</h2>{staff && <dl className="mt-4 grid max-w-2xl gap-3 sm:grid-cols-2">{person("First opened by", opened, finished ? "Not recorded" : "Nobody yet")}{person("Completed by", finished, "Not completed")}</dl>}{o.expected_date && !["completed", "cancelled"].includes(o.status) && <p className="mt-1">Expected by <strong>{day(o.expected_date)}</strong></p>}
    <ol className="mt-4">{events.map((e, i) => { const last = i === latest; return <li key={i} className={`border-l-3 pb-4.5 pl-4.5 ${last && ahead.length ? "border-line" : "border-mint"}`}><span className={`font-semibold ${last && ahead.length ? "text-pine" : ""}`}>{e.status === "opened" ? "Opened" : STATUSES[e.status]}</span>{e.note && `: ${e.note}`}<span className="block text-mute">{when(e.created_at)}{staff && `, by ${e.name ?? "the system"}`}</span></li>; })}
      {ahead.map((s) => <li key={s} className="border-l-3 border-line pb-4.5 pl-4.5 text-mute last:pb-0">{STATUSES[s]}</li>)}</ol>
    {invoices.length > 0 && <p className="mt-4 flex flex-wrap gap-4">{invoices.map((i) => <Link key={i.id} className="btn-quiet" href={`${invoiceBase}/${i.id}`}>Invoice {i.number} ({rupees(i.total_paise)})</Link>)}</p>}</section>;
}
