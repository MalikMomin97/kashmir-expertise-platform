import Link from "next/link";
import { notFound } from "next/navigation";
import { adminCancelAction, advanceAction, deliveryPriceAction, designAction, markPaidAction, markRefundedAction, notReceivedAction, planAction, resultAction, sendQuoteAction, shopMessageAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { DeleteOrder } from "@/components/delete-order";
import { MarkOpened } from "@/components/mark-opened";
import { OrderFacts } from "@/components/order-facts";
import { FileLink, Thread } from "@/components/thread";
import { Badge, Head, OrderBody } from "@/components/ui";
import { orderInvoices } from "@/lib/core/invoices";
import { getCustomer, getOrder } from "@/lib/core/orders";
import { amountDue } from "@/lib/core/payments";
import { rupees } from "@/lib/core/pricing";
import { FULL_REFUND, OWNER_CANCEL, latestQuote } from "@/lib/core/quotes";
import { can, workers } from "@/lib/core/staff";
import { NEXT, orderExtras } from "@/lib/core/workflow";
import { indiaDate, isoDay, orderNumber, when } from "@/lib/format";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Order" };
const STEP = { in_progress: "Start work", ready: "Mark as ready", completed: "Mark as completed" } as Record<string, string>;
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireStaff("orders"), db = await getDb(), o = await getOrder(db, (await params).id);
  if (!o || o.status === "draft") notFound();
  if (o.deleted_at) {
    const kept = await orderInvoices(db, o.id);
    return <><Head title={`Deleted order ${orderNumber(o.number)}`} /><section className="card"><p>This order was deleted {when(o.deleted_at)}. Only its payment records and invoices are kept, for your accounts.</p>{kept.length > 0 && <p className="mt-4 flex flex-wrap gap-4">{kept.map((i) => <Link key={i.id} className="btn-quiet" href={`/admin/orders/${o.id}/invoice/${i.id}`}>Invoice {i.number} ({rupees(i.total_paise)})</Link>)}</p>}</section></>;
  }
  const c = await getCustomer(db, o.user_id), x = await orderExtras(db, o.id, true), invoices = await orderInvoices(db, o.id), people = await workers(db);
  const waiting = o.status === "quote_requested" || o.status === "quote_sent", quote = waiting ? await latestQuote(db, o.id) : null;
  const paid = o.payment_status === "unpaid" ? 0 : (o.price_paise ?? 0) + o.delivery_paid_paise - o.refunded_paise, full = FULL_REFUND.includes(o.status);
  const next = NEXT[o.status], hidden = { orderId: o.id }, live = !["completed", "cancelled"].includes(o.status), unpaid = o.payment_status === "unpaid" && !waiting && live;
  const due = amountDue(o), checks = can(u, "wallet");
  const canDesign = (o.status === "received" || o.status === "design_approval") && !unpaid;
  return <><Head title={`${o.service_name} · ${orderNumber(o.number)}`}><Badge status={o.status} /></Head><p className="-mt-4 mb-5 text-mute">Submitted {when(o.submitted_at)}</p>
    {live && !x.events.some((e) => e.status === "opened" && e.created_by === u.id) && <MarkOpened orderId={o.id} />}
    <div className="space-y-5">
    {c && <section className="card"><h2>Customer</h2><p className="mt-1">{can(u, "customers") ? <Link className="link" href={`/admin/customers/${c.id}`}>{c.name}</Link> : c.name}{c.shop_name && `, ${c.shop_name}`}</p><p className="break-words text-mute"><a href={`tel:+91${c.mobile}`}>{c.mobile}</a> · {c.email}</p></section>}
    {due && <section className="card"><h2>{o.paid_claim_at ? `Check payment of ${rupees(due.paise)}` : `Waiting for ${rupees(due.paise)}`}{due.type === "delivery_charge" && " for delivery"}</h2>
      <p className="mb-4 mt-1 text-mute">{o.paid_claim_at ? `The customer said they paid on ${when(o.paid_claim_at)}. Look for it in your UPI app and on WhatsApp.` : "The customer has not said they paid yet."}{due.type === "charge" && " Work can start after the payment is recorded."}</p>
      {checks ? <div className="max-w-lg space-y-3"><ActionForm prefix="paid-" action={markPaidAction} submit={`Payment of ${rupees(due.paise)} received`} hidden={{ ...hidden, paise: String(due.paise) }} fields={[{ name: "note", label: "UPI reference or note", optional: true, hint: "Only you and your staff see this." }]} />{o.paid_claim_at && <ActionForm prefix="nopay-" action={notReceivedAction} submit="Payment not found" quiet hidden={hidden} />}</div> : <p className="text-mute">Someone who checks payments will record it.</p>}</section>}
    {o.refund_due_paise > 0 && <section className="card"><h2>Return {rupees(o.refund_due_paise)} to the customer</h2><p className="mb-4 mt-1 text-mute">Send it from your UPI app first. Ask for their UPI ID on WhatsApp or call {c?.mobile}. Then record it here.</p>
      {checks && <div className="max-w-lg"><ActionForm prefix="refund-" action={markRefundedAction} submit={`I have sent ${rupees(o.refund_due_paise)}`} hidden={{ ...hidden, paise: String(o.refund_due_paise) }} fields={[{ name: "note", label: "UPI reference or note", optional: true }]} /></div>}</section>}
    {waiting && can(u, "quotes") && <section className="card"><h2>{o.status === "quote_sent" ? "Replace the quote" : "Send a quote"}</h2>
      {quote && <p className="mt-1 text-mute">Last quote: {rupees(quote.price_paise)}, {({ sent: `waiting for an answer until ${when(quote.expires_at)}`, declined: "declined by the customer", expired: "expired", accepted: "accepted" })[quote.status]}.</p>}
      <div className="mt-4 max-w-lg"><ActionForm action={sendQuoteAction} submit="Send quote" hidden={hidden} fields={[{ name: "price", label: "Price for the whole order (₹)", inputMode: "decimal" }, { name: "note", label: "Note to customer", optional: true, hint: "What the price includes." }, { name: "validUntil", label: "Valid until", type: "date", value: indiaDate(7) }]} /></div></section>}
    {live && <div className="grid items-start gap-5 lg:grid-cols-2">
      {!waiting && !unpaid && <section className="card"><h2 className="mb-3">Next step</h2>{next ? <ActionForm prefix="next-" action={advanceAction} submit={STEP[next]} hidden={{ ...hidden, to: next }} /> : <p className="text-mute">{x.designs.some((d) => d.status === "sent") ? "Waiting for the customer to approve the design. Work starts when they do." : "The customer asked for changes. Send a new design."}</p>}</section>}
      <section className="card"><h2 className="mb-3">Plan</h2><ActionForm prefix="plan-" action={planAction} submit="Save plan" quiet hidden={hidden} fields={[{ name: "assigned", label: "Who is doing it", options: [...(o.assigned_to ? [] : [["", "Nobody yet"] as [string, string]]), ...people.map((p): [string, string] => [p.id, `${p.id === u.id ? `${p.name} (me)` : p.name}, ${p.open} open`])], value: o.assigned_to ?? "", hint: "To hand this order over, choose another person and save." }, { name: "expected", label: "Expected date", type: "date", optional: true, value: o.expected_date ? isoDay(o.expected_date) : "", hint: "The customer sees this date." }]} /></section></div>}
    {(canDesign || x.designs.length > 0) && <section className="card"><h2 className="mb-3">Designs</h2>{x.designs.length > 0 && <ul className="mb-5 space-y-3">{x.designs.map((d) => <li key={d.id}>Version {d.version}: <FileLink f={{ id: d.file_id, name: d.file_name, size: 0, status: d.file_status }} /> <span className="font-medium">{{ sent: "Waiting for customer", approved: "Approved", changes: "Changes wanted", replaced: "Replaced" }[d.status]}</span>{d.feedback && <span className="block whitespace-pre-line break-words">“{d.feedback}”</span>}</li>)}</ul>}
      {canDesign && <div className="max-w-lg"><ActionForm prefix="design-" action={designAction} submit="Send for approval" hidden={hidden} fields={[{ name: "note", label: "Note to customer", optional: true, rows: 2 }]} upload={{ label: "Design file", max: 1 }} /></div>}</section>}
    <OrderFacts staff o={o} events={x.events} invoices={invoices} invoiceBase={`/admin/orders/${o.id}/invoice`} />
    <OrderBody o={o} />
    {o.consent_at && <section className="card"><h2>Consent</h2><p className="mt-1">“{o.consent_text}”</p><p className="mt-1 text-mute">Given {when(o.consent_at)}</p></section>}
    {!waiting && o.status !== "cancelled" && !unpaid && <section className="card"><h2 className="mb-3">Finished files or slips</h2>{x.results.length > 0 && <ul className="mb-4 space-y-2">{x.results.map((f) => <li key={f.id}><FileLink f={f} /></li>)}</ul>}<ActionForm prefix="result-" action={resultAction} submit="Give to customer" quiet hidden={hidden} upload={{ label: "Add files", max: 10 }} /></section>}
    {o.delivery_state !== "collection" && <section className="card"><h2>Delivery</h2><p className="mt-1 break-words">{o.delivery_address}</p><p className="mb-4 mt-1 text-mute">{{ requested: unpaid ? "You can set the charge after the order is paid." : "Set the charge. The customer pays it with the scanner.", priced: `Waiting for the customer to pay ${rupees(o.delivery_paise ?? 0)}.`, confirmed: `Confirmed. ${o.delivery_paid_paise ? `${rupees(o.delivery_paid_paise)} paid.` : "No charge."}` }[o.delivery_state]}</p>
      {live && !unpaid && !waiting && !o.paid_claim_at && o.delivery_state !== "confirmed" && can(u, "quotes") && <div className="max-w-xs"><ActionForm prefix="dprice-" action={deliveryPriceAction} submit="Save charge" quiet hidden={hidden} fields={[{ name: "amount", label: "Delivery charge (₹)", inputMode: "decimal", hint: "0 for free delivery." }]} /></div>}</section>}
    <section className="card"><h2 className="mb-3">Messages</h2><Thread messages={x.messages} shop /><ActionForm prefix="msg-" action={shopMessageAction} submit="Save" hidden={hidden} fields={[{ name: "who", label: "Who can see it", options: [["staff", "Staff only"], ["customer", "Customer and staff"]], value: "customer" }, { name: "body", label: "Message", rows: 3 }]} upload={{ label: "Attach files", max: 5, optional: true }} /></section>
    {can(u, "refunds") && OWNER_CANCEL.includes(o.status) && <details className="card"><summary className="cursor-pointer font-medium">Cancel this order</summary><p className="my-3 text-mute">{!paid ? (o.paid_claim_at ? "The customer says they have paid. If you received it, record the payment first, so the refund is recorded too." : "Nothing was paid, so there is no refund.") : full ? `Work has not started, so the full ${rupees(paid)} has to be returned by UPI.` : `Work has started. Choose how much of ${rupees(paid)} to refund.`} This cannot be undone.</p>
      <div className="max-w-lg"><ActionForm prefix="cancel-" action={adminCancelAction} submit="Cancel order" danger hidden={hidden} fields={[{ name: "reason", label: "Reason", hint: "The customer will see this." }, ...(paid && !full ? [{ name: "refund", label: "Refund (₹)", inputMode: "decimal" as const }] : [])]} /></div></details>}
    {u.role === "owner" && o.status === "cancelled" && !o.refund_due_paise && <DeleteOrder id={o.id} name={orderNumber(o.number)} paid={o.payment_status !== "unpaid"} />}
    </div></>;
}
