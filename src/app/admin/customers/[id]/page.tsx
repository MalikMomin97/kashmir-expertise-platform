import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, Head, OrderTable } from "@/components/ui";
import { getCustomer, listOrders } from "@/lib/core/orders";
import { when } from "@/lib/format";
import { getDb, requireStaff } from "@/lib/server";
import { ActionForm } from "@/components/form";
import { can } from "@/lib/core/staff";
import { rupees } from "@/lib/core/pricing";
import { adjustAction, blockAction } from "@/app/actions";
export const metadata = { title: "Customer" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireStaff("customers"), money = can(u, "wallet");
  const db = await getDb(), c = await getCustomer(db, (await params).id);
  if (!c) notFound();
  const blocked = c.status === "blocked", orders = !can(u, "orders") ? [] : (await listOrders(db, { userId: c.id })).rows.filter((o) => o.status !== "draft");
  return <><Head title={c.name}><form action={blockAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="blocked" value={blocked ? "0" : "1"} /><button className={`btn-quiet ${blocked ? "" : "text-danger"}`}>{blocked ? "Unblock customer" : "Block customer"}</button></form></Head>
    <section className="card mb-6">{blocked && <p className="mb-2 font-medium text-danger">Blocked. This customer cannot sign in or order.</p>}{c.shop_name && <p>{c.shop_name}</p>}<p className="break-words">{c.mobile} · {c.email}</p><p className="text-mute">Joined {when(c.created_at)}</p></section>
    {money && <div className="mb-6 grid gap-5 lg:grid-cols-2"><section className="card"><h2>Wallet</h2><p className="mt-1 text-2xl font-semibold tabular-nums">{rupees(c.wallet_paise)}</p><p className="mt-3"><Link className="link" href={`/admin/wallet?customer=${c.id}`}>See all wallet entries</Link></p></section>
      <section className="card"><h2 className="mb-3">Adjust wallet</h2><ActionForm action={adjustAction} submit="Save adjustment" hidden={{ userId: c.id, requestId: randomUUID() }} fields={[{ name: "direction", label: "What to do", options: [["credit", "Add money"], ["debit", "Take money"]], value: "credit" }, { name: "amount", label: "Amount (₹)", inputMode: "decimal" }, { name: "reason", label: "Reason", hint: "The customer will see this. For a UPI payment, write its reference number. Your name is recorded." }]} /></section></div>}
    <h2 className="mb-3">Latest orders</h2>{orders.length ? <div className="card"><OrderTable rows={orders} base="/admin/orders" admin /></div> : <Empty>No orders yet.</Empty>}</>;
}
