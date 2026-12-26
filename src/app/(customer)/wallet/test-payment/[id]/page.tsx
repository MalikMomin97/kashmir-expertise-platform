import { notFound, redirect } from "next/navigation";
import { settleTestAction } from "@/app/actions";
import { Head, one, type SP } from "@/components/ui";
import { rupees } from "@/lib/core/pricing";
import { getTopup } from "@/lib/core/wallet";
import { when } from "@/lib/format";
import { paymentMode } from "@/lib/payments";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Test payment" };
export default async function Page({ params, searchParams }: SP & { params: Promise<{ id: string }> }) {
  const u = await requireCustomer(), t = paymentMode() === "test" ? await getTopup(await getDb(), (await params).id, u.id) : null;
  if (!t) notFound();
  if (t.status !== "pending") redirect(`/wallet?topup=${t.status}`);
  return <><Head title="Test payment" /><section className="card max-w-lg"><p className="rounded-lg bg-amber-50 p-3 font-medium text-saffron">This is a test. No real money is taken.</p>
    <p className="mt-5 text-mute">Amount</p><p className="text-3xl font-semibold tabular-nums">{rupees(t.amount_paise)}</p><p className="mb-5 mt-1 text-mute">Expires {when(t.expires_at)}</p>
    <form action={settleTestAction} className="flex flex-wrap gap-2"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="order" value={one((await searchParams).order) ?? ""} />
      <button className="btn" name="result" value="paid">Pretend payment worked</button><button className="btn-quiet" name="result" value="failed">Pretend payment failed</button></form></section></>;
}
