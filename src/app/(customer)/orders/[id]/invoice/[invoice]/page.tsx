import { notFound } from "next/navigation";
import { InvoiceView } from "@/components/invoice-view";
import { orderInvoices } from "@/lib/core/invoices";
import { getOrder } from "@/lib/core/orders";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Invoice" };
export default async function Page({ params }: { params: Promise<{ id: string; invoice: string }> }) {
  const u = await requireCustomer(), p = await params, db = await getDb(), o = await getOrder(db, p.id, u.id);
  const inv = o && (await orderInvoices(db, o.id)).find((i) => i.id === p.invoice);
  if (!inv) notFound();
  return <InvoiceView inv={inv} o={o} />;
}
