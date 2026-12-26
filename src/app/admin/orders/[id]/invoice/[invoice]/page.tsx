import { notFound } from "next/navigation";
import { InvoiceView } from "@/components/invoice-view";
import { orderInvoices } from "@/lib/core/invoices";
import { getOrder } from "@/lib/core/orders";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Invoice" };
export default async function Page({ params }: { params: Promise<{ id: string; invoice: string }> }) {
  await requireStaff("orders");
  const p = await params, db = await getDb(), o = await getOrder(db, p.id);
  const inv = o && (await orderInvoices(db, o.id)).find((i) => i.id === p.invoice);
  if (!inv) notFound();
  return <InvoiceView inv={inv} o={o} />;
}
