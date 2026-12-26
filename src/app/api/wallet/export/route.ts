import { ledgerCsv } from "@/lib/core/wallet";
import { getCustomer } from "@/lib/core/orders";
import { indiaDate } from "@/lib/format";
import { can } from "@/lib/core/staff";
import { currentUser, getDb, staffReady } from "@/lib/server";

export async function GET(req: Request) {
  const u = await currentUser();
  if (!u || (u.role !== "customer" && !(can(u, "wallet") && staffReady(u)))) return new Response("Please sign in.", { status: 401 });
  const p = new URL(req.url).searchParams, db = await getDb(), admin = u.role !== "customer", asked = p.get("customer");
  if (admin && asked && !(await getCustomer(db, asked))) return new Response("Customer not found.", { status: 404 });
  const csv = await ledgerCsv(db, { userId: admin ? asked || undefined : u.id, type: p.get("type") ?? undefined, from: p.get("from") ?? undefined, to: p.get("to") ?? undefined }, admin);
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="wallet-${indiaDate()}.csv"`, "Cache-Control": "private, no-store" } });
}
