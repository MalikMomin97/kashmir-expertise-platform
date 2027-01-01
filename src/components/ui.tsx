import Link from "next/link";
import { Ticks } from "./charts";
import { STATUSES, type FileRow, type Order, type Status, type SummaryLine } from "@/lib/core/types";
import type { OrderListItem } from "@/lib/core/orders";
import { amountDue } from "@/lib/core/payments";
import { rupees } from "@/lib/core/pricing";
import { fileSize, orderNumber, when } from "@/lib/format";

const TONE: Record<Status, string> = { draft: "bg-fog", quote_requested: "bg-[#ffc9c3]", quote_sent: "bg-[#ffc9c3]", received: "bg-butter", design_approval: "bg-[#ffdca8]", in_progress: "bg-aqua", ready: "bg-[#cfe6d8]", completed: "bg-[#cfe6d8]", cancelled: "bg-fog" };
const BLOCK = ["bg-gold", "bg-sage", "bg-navy text-white", "bg-coral"];
export const Badge = ({ status }: { status: Status }) =>
  <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-[0.8125rem] font-semibold leading-tight text-ink ${TONE[status]}`}>{STATUSES[status]}</span>;
export { Badge as StatusBadge };
export const Stats = ({ items }: { items: [string, string | number, string?][] }) => <ul className={`stagger grid grid-cols-2 gap-3 lg:gap-5 ${items.length === 3 ? "max-sm:[&>:first-child]:col-span-2 sm:grid-cols-3" : "xl:grid-cols-4"}`}>{items.map(([l, v, href], i) => { const tone = BLOCK[i % 4], body = <><span className="block font-medium">{l}</span><span className="num mt-1 block break-words text-[1.625rem] lg:text-3xl">{v}</span></>;
  return <li key={l}>{href ? <Link href={href} className={`block h-full rounded-xl p-4 transition duration-300 hover:-translate-y-1 hover:shadow-lg lg:p-5.5 ${tone}`}>{body}</Link> : <div className={`h-full rounded-xl p-4 lg:p-5.5 ${tone}`}>{body}</div>}</li>; })}</ul>;
export const priceText = (o: Pick<Order, "price_paise" | "status">) => o.price_paise === null ? ({ draft: "Not complete", quote_sent: "Quote ready", cancelled: "No charge" } as Partial<Record<Status, string>>)[o.status] ?? "Quote pending" : rupees(o.price_paise);
/** Anything still to do about money, shown under the amount. */
const Money = ({ o }: { o: Order }) => { const t = o.refund_due_paise > 0 ? "Refund to send" : !amountDue(o) ? null : o.paid_claim_at ? "Checking payment" : amountDue(o)!.type === "charge" ? "Not paid" : "Delivery not paid"; return t && <span className="block text-sm font-medium text-saffron">{t}</span>; };
export const Head = ({ title, children }: { title: string; children?: React.ReactNode }) =>
  <div className="head"><h1>{title}</h1>{children}</div>;
export const Notice = ({ children }: { children: React.ReactNode }) => <p role="status" className="pop mb-5 rounded-lg bg-butter p-4 font-semibold">{children}</p>;
export const Empty = ({ children }: { children: React.ReactNode }) => <div className="card py-12 text-center text-mute"><span aria-hidden className="mx-auto mb-4 block h-1.5 w-9 rounded-full bg-gold" />{children}</div>;

/** A table on wide screens and a stacked list on phones. */
export function OrderTable({ rows, base, admin }: { rows: OrderListItem[]; base: string; admin?: boolean }) {
  return <><table className="grid-table max-md:hidden"><thead><tr><th>Order</th>{admin && <th>Customer</th>}<th>Item</th><th>Amount</th><th>Status</th>{admin && <th>With</th>}<th><span className="sr-only">Open</span></th></tr></thead><tbody>{rows.map((o) => <tr key={o.id}>
      <td className="whitespace-nowrap">{orderNumber(o.number)}<span className="block text-sm text-mute">{when(o.submitted_at ?? o.updated_at)}</span></td>{admin && <td>{o.customer}<span className="block text-sm text-mute">{o.customer_mobile}</span></td>}<td>{o.service_name}</td><td className="whitespace-nowrap tabular-nums">{priceText(o)}<Money o={o} /></td><td><Badge status={o.status} />{o.status !== "cancelled" && o.status !== "draft" && <span className="mt-2 block"><Ticks status={o.status} /></span>}</td>
      {admin && <td>{o.worker ?? <span className="text-mute">Nobody</span>}</td>}<td className="text-right"><Link className="btn-quiet" href={`${base}/${o.id}`} aria-label={`Open order ${orderNumber(o.number)}`}>Open</Link></td></tr>)}</tbody></table>
    <ul className="divide-y divide-line md:hidden">{rows.map((o) => <li key={o.id}><Link href={`${base}/${o.id}`} className="block py-3.5"><span className="flex items-start justify-between gap-3"><span className="font-semibold">{o.service_name}</span><span className="whitespace-nowrap text-right tabular-nums">{priceText(o)}<Money o={o} /></span></span>
      <span className="mt-1.5 flex items-center justify-between gap-3"><span className="min-w-0 text-sm text-mute">{orderNumber(o.number)} · {when(o.submitted_at ?? o.updated_at)}{admin && <span className="block">{o.customer}, {o.customer_mobile}<span className="block">With: {o.worker ?? "nobody"}</span></span>}</span><Badge status={o.status} /></span></Link></li>)}</ul></>;
}
export function Filters({ q, status, options, placeholder, who, people }: { q?: string; status?: string; options?: Status[]; placeholder: string; who?: string; people?: [string, string][] }) {
  return <form className="mb-5 flex flex-wrap gap-2"><input name="q" defaultValue={q} placeholder={placeholder} aria-label="Search" className="input min-w-0 flex-1 basis-56" />
    {options && <select name="status" defaultValue={status ?? ""} aria-label="Status" className="input w-auto"><option value="">All statuses</option>{people && <><option value="open">Not finished</option><option value="unpaid">Waiting for payment</option><option value="refund">Refund to send</option></>}{options.map((s) => <option key={s} value={s}>{STATUSES[s]}</option>)}</select>}
    {people && <select name="who" defaultValue={who ?? ""} aria-label="Who has it" className="input w-auto max-w-full"><option value="">Everyone&apos;s orders</option>{people.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
    <button className="btn-quiet">Search</button></form>;
}
export function Pages({ page, pages, params }: { page: number; pages: number; params: Record<string, string | undefined> }) {
  if (pages < 2) return null;
  const to = (p: number) => "?" + new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)) as Record<string, string>, page: String(p) });
  return <nav aria-label="Pages" className="mt-5 flex items-center justify-between">{page > 1 ? <Link className="btn-quiet" href={to(page - 1)}>Previous</Link> : <span />}
    <span className="text-mute">Page {page} of {pages}</span>{page < pages ? <Link className="btn-quiet" href={to(page + 1)}>Next</Link> : <span />}</nav>;
}
export function OrderBody({ o }: { o: Order & { files: FileRow[] } }) {
  const row = (l: SummaryLine) => <div key={l.label} className="grid grid-cols-[9rem_1fr] gap-3 py-2"><dt className="text-mute">{l.label}</dt><dd className="break-words">{l.value}</dd></div>;
  return <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
    {o.status === "cancelled" && <section className="card lg:col-span-2"><h2>Cancelled {o.cancelled_by === "shop" ? "by Kashmir Expertise" : "by the customer"}</h2><p className="mt-1 text-mute">{when(o.cancelled_at)}{o.cancel_reason && `. Reason: ${o.cancel_reason}`}</p></section>}
    <section className="card"><h2 className="mb-2">Order details</h2><dl className="divide-y divide-line">{o.summary.map(row)}{row({ label: "Notes", value: o.notes || "None" })}</dl></section>
    <div className="space-y-5"><section className="card"><h2>Price</h2><p className="num mt-1 text-[2rem]">{priceText(o)}</p>
      <p className="mt-1 text-mute">{o.payment_status === "paid" ? `Paid${o.delivery_paid_paise ? `, plus ${rupees(o.delivery_paid_paise)} delivery` : ""}.` : o.payment_status === "refunded" ? "Refunded in full." : o.payment_status === "partly_refunded" ? `${rupees(o.refunded_paise)} refunded.` : o.status === "cancelled" ? "Nothing was paid." : o.price_paise === null ? "Nothing is charged until a quote is accepted." : "Not paid."}</p></section>
      <section className="card"><h2 className="mb-2">Files</h2>{o.files.length ? <ul className="space-y-2">{o.files.map((f) => <li key={f.id}>{f.doc_key && <span className="text-mute">Document: </span>}<a className="link break-all" href={`/api/files/${f.id}`}>{f.name}</a> <span className="text-sm text-mute">{fileSize(f.size)}</span></li>)}</ul> : <p className="text-mute">No files attached.</p>}</section></div>
  </div>;
}
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
export type SP = { searchParams: Promise<Record<string, string | string[] | undefined>> };
