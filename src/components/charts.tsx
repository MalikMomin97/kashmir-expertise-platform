import { rupees } from "@/lib/core/pricing";
import type { Status } from "@/lib/core/types";
/* Every value is also written beside its mark, so nothing depends on telling colours apart or on hovering. */
const money = (p: number) => (p < 0 ? "−" : "") + rupees(Math.round(Math.abs(p) / 100) * 100);

const STEP: Partial<Record<Status, number>> = { quote_requested: 1, quote_sent: 2, received: 4, design_approval: 5, in_progress: 7, ready: 9, completed: 10 };
/** How far along an order is, in ten small marks. The status is always shown next to it. */
export const Ticks = ({ status }: { status: Status }) => <span aria-hidden className="flex gap-[3px]">{Array.from({ length: 10 }, (_, i) => <span key={i} className={`h-3 w-1 rounded-full ${i < (STEP[status] ?? 0) ? "bg-mint" : "bg-line"}`} />)}</span>;

/** The stages of one order, for the checklist on the home page. */
export function stepsFor(status: Status) {
  const all: [Status, string][] = status === "quote_requested" || status === "quote_sent" ? [["quote_requested", "Quote requested"], ["quote_sent", "Quote ready"], ["received", "Order placed"], ["ready", "Ready"]] : [["received", "Order placed"], ...(status === "design_approval" ? [["design_approval", "Design approval"] as [Status, string]] : []), ["in_progress", "In progress"], ["ready", "Ready"], ["completed", "Completed"]];
  const at = all.findIndex(([s]) => s === status);
  return { percent: (STEP[status] ?? 0) * 10, list: all.map(([, label], i) => ({ label, done: i < at, now: i === at })) };
}

export type Slice = { label: string; n: number; color: string; href: string };
export function Ring({ data, label }: { data: Slice[]; label: string }) {
  const total = data.reduce((s, d) => s + d.n, 0), r = 62, round = 2 * Math.PI * r, shown = data.filter((d) => d.n), gap = shown.length > 1 ? 10 : 0;
  let at = 0;
  return <div className="flex flex-wrap items-center justify-center gap-x-9 gap-y-5"><svg viewBox="0 0 160 160" className="w-44 shrink-0" role="img" aria-label={`${total} ${label}: ${shown.map((d) => `${d.label} ${d.n}`).join(", ") || "none"}`}>
      <circle cx="80" cy="80" r="74" fill="none" stroke="var(--color-line)" /><circle cx="80" cy="80" r={r} fill="none" stroke="#f1f3f6" strokeWidth="7" />
      {shown.map((d) => { const len = d.n / total * round, a = at; at += len; return <circle key={d.label} cx="80" cy="80" r={r} fill="none" stroke={d.color} strokeWidth="7" strokeLinecap={shown.length > 1 ? "round" : "butt"} strokeDasharray={`${Math.max(.1, len - gap)} ${round}`} strokeDashoffset={-(a + gap / 2)} transform="rotate(-90 80 80)"><title>{`${d.label}: ${d.n}`}</title></circle>; })}
      <text x="80" y="82" textAnchor="middle" className="num fill-ink" fontSize="28">{total}</text><text x="80" y="100" textAnchor="middle" className="fill-mute" fontSize="11">{label}</text></svg>
    <ul className="min-w-44 flex-1 space-y-1">{data.map((d) => <li key={d.label}><a href={d.href} className="flex items-center gap-2.5 rounded-lg px-2 py-1 hover:bg-tint"><span aria-hidden className="h-1.5 w-3.5 rounded-full" style={{ background: d.color }} /><span className="flex-1">{d.label}</span><span className="font-semibold tabular-nums">{d.n}</span></a></li>)}</ul></div>;
}

export function Bars({ rows }: { rows: { name: string; paise: number }[] }) {
  const top = Math.max(1, ...rows.map((r) => r.paise));
  return <ul className="space-y-3.5">{rows.map((r) => <li key={r.name}><span className="flex justify-between gap-3"><span className="min-w-0 truncate text-mute">{r.name}</span><span className="font-semibold tabular-nums">{money(r.paise)}</span></span>
    <span aria-hidden className="mt-1.5 block h-1.5 rounded-full bg-[#f1f3f6]"><span className="growx block h-full rounded-full bg-gold" style={{ width: `${Math.max(0, r.paise) / top * 100}%` }} /></span></li>)}</ul>;
}

export function Months({ data }: { data: { month: string; paise: number }[] }) {
  const top = Math.max(1, ...data.map((d) => d.paise)), now = data.length - 1;
  const name = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "short" });
  return <ol className="flex h-40 items-stretch gap-1.5">{data.map((d, i) => <li key={d.month} title={`${name(d.month)}: ${money(d.paise)}`} className="flex min-w-0 flex-1 flex-col text-center text-xs">
    <span className="flex min-h-0 flex-1 flex-col items-center justify-end"><span className={`whitespace-nowrap tabular-nums ${i === now ? "font-semibold" : "text-mute"}`}>{money(d.paise)}</span><span aria-hidden className={`growy mt-1 block w-4 rounded-full ${d.paise > 0 ? (i === now ? "bg-navy" : "bg-gold") : "bg-[#d5d5d5]"}`} style={{ height: `max(.75rem, ${Math.max(0, d.paise) / top * 78}%)` }} /></span><span className={`pt-1.5 ${i === now ? "font-semibold" : "text-mute"}`}>{name(d.month)}</span></li>)}</ol>;
}

export function DoneCard({ done, open }: { done: number; open: number }) {
  const all = done + open, pct = all ? Math.round(done / all * 100) : 0;
  return <section className="sky low flex flex-col rounded-xl p-5 pb-16 sm:p-6 sm:pb-16"><h2>Orders completed</h2>{all ? <><div className="my-5 flex items-center gap-4"><p><span className="num block text-3xl">{pct}%</span><span className="text-sm">Done</span></p>
      <span aria-hidden className="relative h-1.5 flex-1 rounded-full bg-white/30"><span className="growx block h-full rounded-full bg-white" style={{ width: `${pct}%` }} /></span><p className="text-right"><span className="num block text-3xl">{100 - pct}%</span><span className="text-sm">Open</span></p></div><p className="text-sm">{done} of {all} orders are finished.</p></> : <p className="mt-3">No orders yet.</p>}</section>;
}
