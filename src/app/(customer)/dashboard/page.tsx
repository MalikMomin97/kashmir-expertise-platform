import { Plus } from "lucide-react";
import Link from "next/link";
import { ServiceBrowser } from "@/components/service-browser";
import { Empty, OrderTable, Stats } from "@/components/ui";
import { countByStatus, listOrders, waitingForCustomer } from "@/lib/core/orders";
import { amountDue } from "@/lib/core/payments";
import { rupees } from "@/lib/core/pricing";
import { tiles } from "@/lib/core/service-list";
import { listServices } from "@/lib/core/services";
import { orderNumber } from "@/lib/format";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Home" };
const SHOWN = 5;
/** Order counts, anything waiting for an answer, and what can be ordered. Finished and unfinished orders are on My orders. */
export default async function Page() {
  const u = await requireCustomer(), db = await getDb();
  const services = await listServices(db, true), n = await countByStatus(db, u.id), open = await listOrders(db, { userId: u.id, status: "open" }), waiting = await waitingForCustomer(db, u.id);
  return <><div className="head"><h1>Welcome, {u.name.split(" ")[0]}!</h1><Link className="btn" href="/services"><Plus aria-hidden className="size-4.5" />New order</Link></div>
    {waiting.map((o) => { const due = o.paid_claim_at ? null : amountDue(o); return <Link key={o.id} href={`/orders/${o.id}`} className="mb-4 flex items-center justify-between gap-4 rounded-xl bg-butter p-4"><span><span className="block font-bold">{o.service_name}, {orderNumber(o.number)}</span><span className="text-sm">{o.status === "quote_sent" ? "Your quote is ready" : due ? `Pay ${rupees(due.paise)} ${due.type === "charge" ? "to start this order" : "for delivery"}` : "Design ready for your approval"}</span></span><span className="btn btn-dark">{due ? "Pay" : "Review"}</span></Link>; })}
    <div className="mb-6"><Stats items={[["Open", open.total, "/orders?status=open"], ["In progress", n.in_progress ?? 0, "/orders?status=in_progress"], ["Ready", n.ready ?? 0, "/orders?status=ready"]]} /></div>
    {open.rows.length > 0 && <section className="card mb-6"><div className="mb-4 flex items-center justify-between gap-3"><h2>Open orders</h2><Link className="link" href="/orders">All my orders</Link></div><OrderTable rows={open.rows.slice(0, SHOWN)} base="/orders" /></section>}
    <section className="panel"><div className="mb-4 flex items-center justify-between gap-3"><h2>Order a service</h2><Link className="link" href="/services">See all</Link></div>{services.length ? <ServiceBrowser quiet services={tiles(services)} /> : <Empty>Nothing is available here right now.</Empty>}</section></>;
}
