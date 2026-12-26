import { notFound, redirect } from "next/navigation";
import { PayButton } from "@/components/pay-button";
import { Head, one, type SP } from "@/components/ui";
import { rupees } from "@/lib/core/pricing";
import { getTopup } from "@/lib/core/wallet";
import { paymentMode } from "@/lib/payments";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Add money" };
export default async function Page({ params, searchParams }: SP & { params: Promise<{ id: string }> }) {
  const u = await requireCustomer(), t = paymentMode() === "razorpay" ? await getTopup(await getDb(), (await params).id, u.id) : null, order = one((await searchParams).order) ?? "";
  if (!t?.gateway_order_id) notFound();
  if (t.status !== "pending") redirect(`/wallet?topup=${t.status}`);
  return <><Head title="Add money" /><section className="card max-w-lg"><p className="text-mute">Amount</p><p className="mb-5 text-3xl font-semibold tabular-nums">{rupees(t.amount_paise)}</p>
    <PayButton id={t.id} keyId={process.env.RAZORPAY_KEY_ID!} orderId={t.gateway_order_id} amount={t.amount_paise} user={{ name: u.name, email: u.email, contact: `+91${u.mobile}` }} back={/^[0-9a-f-]{36}$/i.test(order) ? `/orders/${order}?topup=paid` : "/wallet?topup=paid"} /></section></>;
}
