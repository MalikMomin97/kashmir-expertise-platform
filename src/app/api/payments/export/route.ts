import { ledgerCsv } from "@/lib/core/payments";
import { getCustomer } from "@/lib/core/orders";
import { indiaDate } from "@/lib/format";
import { can } from "@/lib/core/staff";
import { currentUser, getDb } from "@/lib/server";

export async function GET(req: Request) {
  const u = await currentUser();
  if (!u || !can(u, "wallet")) return new Response("Please sign in.", { status: 401 });
  const p = new URL(req.url).searchParams, db = await getDb(), asked = p.get("customer");
  if (asked && !(await getCustomer(db, asked))) return new Response("Customer not found.", { status: 404 });
  const csv = await ledgerCsv(db, { userId: asked || undefined, type: p.get("type") ?? undefined, from: p.get("from") ?? undefined, to: p.get("to") ?? undefined });
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="payments-${indiaDate()}.csv"`, "Cache-Control": "private, no-store" } });
}
