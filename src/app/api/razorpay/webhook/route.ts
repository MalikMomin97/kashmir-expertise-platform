import { creditPayment, validSignature, type Payment } from "@/lib/core/gateway";
import { getDb } from "@/lib/server";
/** Repeats and any order of arrival are fine; see creditPayment. An error makes Razorpay try again. */
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET, raw = await req.text();
  if (!secret || !validSignature(raw, req.headers.get("x-razorpay-signature"), secret)) return new Response("Bad signature.", { status: 400 });
  const e = JSON.parse(raw), p: Payment | undefined = e.payload?.payment?.entity;
  if (p && (e.event === "payment.captured" || e.event === "order.paid")) {
    const r = await creditPayment(await getDb(), p);
    if (r === "mismatch" || r === "unknown") console.error("Payment needs checking", r, p.id);
  }
  return new Response("ok");
}
