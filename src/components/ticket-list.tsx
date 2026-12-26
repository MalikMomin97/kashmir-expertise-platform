import Link from "next/link";
import type { Ticket } from "@/lib/core/workflow";
import { when } from "@/lib/format";
export const T_STATUS = { open: "Open", answered: "Answered", closed: "Closed" };
export const TicketList = ({ rows, base, admin }: { rows: Ticket[]; base: string; admin?: boolean }) => <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">{rows.map((t) => <li key={t.id}><Link className="flex items-center justify-between gap-4 p-4 hover:bg-paper" href={`${base}/${t.id}`}>
  <span className="min-w-0"><span className="block truncate font-medium">{t.subject}</span><span className="text-sm text-mute">T-{t.number} · {when(t.updated_at)}{admin && ` · ${t.customer}, ${t.customer_mobile}`}</span></span><span className={t.status === "open" ? "font-medium text-saffron" : "text-mute"}>{T_STATUS[t.status]}</span></Link></li>)}</ul>;
