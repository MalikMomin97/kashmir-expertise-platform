import { creditPayment } from "@/lib/core/gateway";
import { getTopup } from "@/lib/core/wallet";
import { gateway, paymentMode } from "@/lib/payments";
import { currentUser, getDb } from "@/lib/server";
/** The browser only says "please check". The answer comes from Razorpay itself. */
export async function POST(req: Request) {
  const u = await currentUser(), id = (await req.json().catch(() => null))?.id, db = await getDb();
  const t = u && typeof id === "string" && paymentMode() === "razorpay" ? await getTopup(db, id, u.id) : null;
  if (!t?.gateway_order_id) return Response.json({ status: "unknown" }, { status: 404 });
  if (t.status !== "paid") for (const p of await gateway().orderPayments(t.gateway_order_id)) await creditPayment(db, p);
  return Response.json({ status: (await getTopup(db, id, u!.id))!.status });
}
