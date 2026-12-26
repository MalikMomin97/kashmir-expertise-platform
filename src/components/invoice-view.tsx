import { rupees } from "@/lib/core/pricing";
import type { Invoice } from "@/lib/core/invoices";
import type { Order } from "@/lib/core/types";
import { orderNumber, when } from "@/lib/format";
import { PrintButton } from "./print-button";
export function InvoiceView({ inv, o }: { inv: Invoice; o: Order }) {
  const { seller, buyer, gst, line, summary } = inv.details;
  const row = (l: string, v: string, strong = false) => <div className={`flex justify-between py-1 ${strong ? "border-t border-line text-lg font-semibold" : ""}`}><span>{l}</span><span className="tabular-nums">{v}</span></div>;
  return <><div className="mb-4 print:hidden"><PrintButton /></div><article className="card max-w-3xl sm:p-8 print:max-w-none print:border-0 print:p-0">
    <header className="flex flex-wrap justify-between gap-5 border-b border-line pb-5"><div className="max-w-sm"><h1>{seller.businessName}</h1><p className="mt-1">{seller.address}</p><p>{seller.phone} · {seller.email}</p>{seller.gstin && <p>GSTIN: {seller.gstin}</p>}</div>
      <div className="sm:text-right"><p className="text-lg font-semibold">{gst ? "Tax invoice" : "Invoice"}</p><p>{inv.number}</p><p>{when(inv.issued_at)}</p><p>Order {orderNumber(inv.details.orderNumber)}</p></div></header>
    <section className="py-5"><p className="text-mute">Billed to</p><p className="font-medium">{buyer.name}{buyer.shop && `, ${buyer.shop}`}</p><p>{buyer.mobile} · {buyer.email}</p></section>
    <section className="border-t border-line py-5"><p className="font-medium">{line}</p>{summary.map((s) => <p key={s.label} className="text-mute">{s.label}: {s.value}</p>)}</section>
    <section className="ml-auto max-w-xs border-t border-line pt-4">{gst && <>{row("Taxable value", rupees(gst.taxable))}{row(`CGST ${gst.rate / 2}%`, rupees(gst.cgst))}{row(`SGST ${gst.rate / 2}%`, rupees(gst.sgst))}</>}{row("Total", rupees(inv.total_paise), true)}<p className="text-mute">Paid from wallet</p></section>
    {o.refunded_paise > 0 && <p className="mt-5 font-medium">This order was cancelled. {rupees(o.refunded_paise)} was refunded to the wallet for the whole order.</p>}{seller.invoiceNote && <p className="mt-6 whitespace-pre-line text-mute">{seller.invoiceNote}</p>}</article></>;
}
