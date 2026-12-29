import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderForm } from "@/components/order-form";
import { Empty, Head, one, type SP } from "@/components/ui";
import { getOrder } from "@/lib/core/orders";
import { getService } from "@/lib/core/services";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "New order" };
export default async function Page({ params, searchParams }: SP & { params: Promise<{ serviceId: string }> }) {
  const u = await requireCustomer(), db = await getDb(), s = await getService(db, (await params).serviceId);
  if (!s) notFound();
  if (!s.active) return <><Head title={s.name} /><Empty>This service is not available right now. <Link className="link" href="/dashboard">See other services</Link></Empty></>;
  const id = one((await searchParams).draft);
  const d = id ? await getOrder(db, id, u.id) : null;
  if (id && (!d || d.status !== "draft" || d.service_id !== s.id)) notFound();
  return <><Head title={s.name} /><p className="-mt-5 mb-7 text-mute">{s.description}</p>
    <OrderForm key={d?.id ?? s.id} newId={randomUUID()} balance={u.wallet_paise} service={{ id: s.id, name: s.name, category: s.category, pricing: s.pricing, fields: s.fields, documents: s.documents, consent_text: s.consent_text }} draft={d ? { id: d.id, input: d.input, notes: d.notes, files: d.files } : null} /></>;
}
