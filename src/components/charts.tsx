import { rupees } from "@/lib/core/pricing";
import type { Status } from "@/lib/core/types";
/* Every value is also written beside its mark, so nothing depends on telling colours apart or on hovering. */
const money = (p: number) => (p < 0 ? "−" : "") + rupees(Math.round(Math.abs(p) / 100) * 100);

const STEP: Partial<Record<Status, number>> = { quote_requested: 1, quote_sent: 2, received: 4, design_approval: 5, in_progress: 7, ready: 9, completed: 10 };
/** How far along an order is, in ten small marks. The status is always shown next to it. */
export const Ticks = ({ status }: { status: Status }) => <span aria-hidden className="flex gap-[3px]">{Array.from({ length: 10 }, (_, i) => <span key={i} className={`h-3 w-1 rounded-full ${i < (STEP[status] ?? 0) ? "bg-mint" : "bg-line"}`} />)}</span>;

export function Months({ data }: { data: { month: string; paise: number }[] }) {
  const top = Math.max(1, ...data.map((d) => d.paise)), now = data.length - 1;
  const name = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "short" });
  return <ol className="flex h-40 items-stretch gap-1.5">{data.map((d, i) => <li key={d.month} title={`${name(d.month)}: ${money(d.paise)}`} className="flex min-w-0 flex-1 flex-col text-center text-xs">
    <span className="flex min-h-0 flex-1 flex-col items-center justify-end"><span className={`whitespace-nowrap tabular-nums ${i === now ? "font-semibold" : "text-mute"}`}>{money(d.paise)}</span><span aria-hidden className={`growy mt-1 block w-4 rounded-full ${d.paise > 0 ? (i === now ? "bg-navy" : "bg-gold") : "bg-[#d5d5d5]"}`} style={{ height: `max(.75rem, ${Math.max(0, d.paise) / top * 78}%)` }} /></span><span className={`pt-1.5 ${i === now ? "font-semibold" : "text-mute"}`}>{name(d.month)}</span></li>)}</ol>;
}
