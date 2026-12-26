import Link from "next/link";
import { STATUSES, type FileRow, type Order, type Status, type SummaryLine } from "@/lib/core/types";
import type { OrderListItem } from "@/lib/core/orders";
import { rupees } from "@/lib/core/pricing";
import { fileSize, orderNumber, when } from "@/lib/format";

const TONE: Partial<Record<Status, string>> = { draft: "bg-gray-100 text-gray-700", cancelled: "bg-red-50 text-danger", completed: "bg-tint text-pine", ready: "bg-tint text-pine" };
export const Badge = ({ status }: { status: Status }) =>
  <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium ${TONE[status] ?? "bg-amber-50 text-saffron"}`}>{STATUSES[status]}</span>;
export const priceText = (o: Pick<Order, "price_paise" | "status">) => o.price_paise === null ? ({ draft: "Not complete", quote_sent: "Quote ready", cancelled: "No charge" } as Partial<Record<Status, string>>)[o.status] ?? "Quote pending" : rupees(o.price_paise);
export const Head = ({ title, children }: { title: string; children?: React.ReactNode }) =>
  <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1>{title}</h1>{children}</div>;
export const Notice = ({ children }: { children: React.ReactNode }) => <p role="status" className="mb-5 rounded-lg bg-tint p-3">{children}</p>;
export const Empty = ({ children }: { children: React.ReactNode }) => <div className="card py-10 text-center text-mute">{children}</div>;

export function OrderList({ rows, base, admin }: { rows: OrderListItem[]; base: string; admin?: boolean }) {
  return <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">{rows.map((o) => <li key={o.id}>
    <Link href={`${base}/${o.id}`} className="grid gap-x-4 gap-y-1 p-4 hover:bg-paper sm:grid-cols-[1fr_auto_7rem] sm:items-center">
      <span className="min-w-0"><span className="block truncate font-medium">{o.service_name}</span>
        <span className="block text-sm text-mute">{orderNumber(o.number)} · {when(o.submitted_at ?? o.updated_at)}{admin && <> · {o.customer}, {o.customer_mobile}</>}</span></span>
      <span><Badge status={o.status} /></span><span className="font-medium tabular-nums sm:text-right">{priceText(o)}</span>
    </Link></li>)}</ul>;
}
export function Filters({ q, status, options, placeholder }: { q?: string; status?: string; options?: Status[]; placeholder: string }) {
  return <form className="mb-5 flex flex-wrap gap-2"><input name="q" defaultValue={q} placeholder={placeholder} aria-label="Search" className="input min-w-0 flex-1 basis-56" />
    {options && <select name="status" defaultValue={status ?? ""} aria-label="Status" className="input w-auto"><option value="">All statuses</option>{options.map((s) => <option key={s} value={s}>{STATUSES[s]}</option>)}</select>}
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
    <div className="space-y-5"><section className="card"><h2>Price</h2><p className="mt-1 text-2xl font-semibold tabular-nums">{priceText(o)}</p>
      <p className="mt-1 text-mute">{o.payment_status === "paid" ? `Paid from wallet${o.delivery_paid_paise ? `, plus ${rupees(o.delivery_paid_paise)} delivery` : ""}.` : o.payment_status === "refunded" ? "Refunded in full to the wallet." : o.payment_status === "partly_refunded" ? `${rupees(o.refunded_paise)} refunded to the wallet.` : o.status === "cancelled" ? "Nothing was charged." : o.price_paise === null ? "Nothing is charged until a quote is accepted." : "Not paid."}</p></section>
      <section className="card"><h2 className="mb-2">Files</h2>{o.files.length ? <ul className="space-y-2">{o.files.map((f) => <li key={f.id}>{f.doc_key && <span className="text-mute">Document: </span>}<a className="link break-all" href={`/api/files/${f.id}`}>{f.name}</a> <span className="text-sm text-mute">{fileSize(f.size)}</span></li>)}</ul> : <p className="text-mute">No files attached.</p>}</section></div>
  </div>;
}
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
export type SP = { searchParams: Promise<Record<string, string | string[] | undefined>> };
