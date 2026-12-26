import { json, type Db, type Q } from "./db.ts";
import { getSettings, type Settings } from "./settings.ts";

export type InvoiceDetails = { seller: Pick<Settings, "businessName" | "address" | "phone" | "email" | "gstin" | "invoiceNote">; buyer: { name: string; shop: string | null; mobile: string; email: string }; orderNumber: number; line: string; summary: { label: string; value: string }[]; gst: { rate: number; taxable: number; cgst: number; sgst: number } | null };
export type Invoice = { id: string; number: string; order_id: string; total_paise: number; details: InvoiceDetails; issued_at: Date };

/** Indian financial year, April to March, in Indian time: "26-27". */
export function financialYear(d = new Date()) {
  const i = new Date(d.getTime() + 19800000), y = i.getUTCMonth() < 3 ? i.getUTCFullYear() - 1 : i.getUTCFullYear();
  return `${String(y).slice(2)}-${String(y + 1).slice(2)}`;
}
/** Prices include GST, so it is taken out of the total. The parts always add back up to the total. */
export function splitGst(total: number, rate: number) {
  const tax = Math.round(total - total / (1 + rate / 100)), cgst = Math.floor(tax / 2);
  return { rate, taxable: total - tax, cgst, sgst: tax - cgst };
}
/** Runs in the same transaction as the charge: no invoice without a payment, and no gaps in the numbers. */
export async function issueInvoice(q: Q, orderId: string, type: "charge" | "delivery_charge") {
  const [e] = await q.query(`select e.id::text id, -e.amount_paise total, o.number, o.service_name, o.summary, u.name, u.shop_name, u.mobile, u.email
    from wallet_entries e join orders o on o.id=e.order_id join users u on u.id=o.user_id where e.order_id=$1 and e.type=$2`, [orderId, type]);
  const s = await getSettings(q), fy = financialYear();
  const [c] = await q.query("insert into invoice_counters(year,last) values ($1,1) on conflict (year) do update set last=invoice_counters.last+1 returning last", [fy]);
  const details: InvoiceDetails = {
    seller: { businessName: s.businessName, address: s.address, phone: s.phone, email: s.email, gstin: s.gstin, invoiceNote: s.invoiceNote },
    buyer: { name: e.name, shop: e.shop_name, mobile: e.mobile, email: e.email }, orderNumber: e.number,
    line: type === "charge" ? e.service_name : `Delivery of ${e.service_name}`, summary: type === "charge" ? e.summary : [],
    gst: s.gstin && s.gstRate ? splitGst(e.total, s.gstRate) : null,
  };
  await q.query("insert into invoices(number,entry_id,order_id,total_paise,details) values ($1,$2::text::bigint,$3,$4::int,$5::text::jsonb)",
    [`KE/${fy}/${String(c.last).padStart(5, "0")}`, e.id, orderId, e.total, json(details)]);
}
export const orderInvoices = (db: Db, orderId: string) => db.query<Invoice>("select id,number,order_id,total_paise,details,issued_at from invoices where order_id=$1 order by issued_at, number", [orderId]);
