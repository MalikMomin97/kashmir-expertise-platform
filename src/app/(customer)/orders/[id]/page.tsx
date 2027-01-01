import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelAction, customerMessageAction, deleteDraftAction, deliveryAction, designAnswerAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { OrderFacts } from "@/components/order-facts";
import { QuoteCard } from "@/components/quote-card";
import { FileLink, Thread } from "@/components/thread";
import { PayCard } from "@/components/upi-scanner";
import { Badge, Head, Notice, OrderBody, one, type SP } from "@/components/ui";
import { orderInvoices } from "@/lib/core/invoices";
import { getOrder } from "@/lib/core/orders";
import { amountDue } from "@/lib/core/payments";
import { rupees } from "@/lib/core/pricing";
import { FULL_REFUND, latestQuote } from "@/lib/core/quotes";
import { getSettings } from "@/lib/core/settings";
import { refundMessage, whatsapp } from "@/lib/core/upi";
import { orderExtras } from "@/lib/core/workflow";
import { orderNumber, when } from "@/lib/format";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Order" };
export default async function Page({ params, searchParams }: SP & { params: Promise<{ id: string }> }) {
  const u = await requireCustomer(), db = await getDb(), o = await getOrder(db, (await params).id, u.id);
  if (!o) notFound();
  const sp = await searchParams, saved = one(sp.saved), draft = o.status === "draft", x = await orderExtras(db, o.id, false), invoices = await orderInvoices(db, o.id);
  const quote = o.status.startsWith("quote_") ? await latestQuote(db, o.id) : null;
  const due = amountDue(o), s = await getSettings(db), refundChat = o.refund_due_paise ? whatsapp(s.phone, refundMessage(s.businessName, u, o, o.refund_due_paise)) : null;
  const design = o.status === "design_approval" ? x.designs.find((d) => d.status === "sent") : null, older = x.designs.filter((d) => d !== design);
  const hidden = { orderId: o.id }, active = !["draft", "completed", "cancelled"].includes(o.status), paid = (o.price_paise ?? 0) + o.delivery_paid_paise;
  return <>{saved === "submitted" && !draft && <Notice>{o.status === "quote_requested" ? "Request sent. We will send you a price." : due && !o.paid_claim_at ? `Order placed. Now pay ${rupees(due.paise)} with the scanner below.` : "Order placed."}</Notice>}
    {saved === "accepted" && o.status === "received" && <Notice>Quote accepted. Now pay with the scanner below.</Notice>}{saved === "declined" && o.status === "quote_requested" && <Notice>Quote declined. We may send you another price.</Notice>}
    {saved === "draft" && draft && <Notice>Draft saved. We will not see it until you submit it.</Notice>}
    <Head title={`${o.service_name} · ${orderNumber(o.number)}`}><Badge status={o.status} /></Head>
    <p className="-mt-4 mb-5 text-mute">{o.submitted_at ? `Submitted ${when(o.submitted_at)}` : `Last saved ${when(o.updated_at)}`}</p>
    <div className="space-y-5">
      {draft && <div className="flex flex-wrap gap-2"><Link className="btn" href={`/order/${o.service_id}?draft=${o.id}`}>Continue this order</Link><form action={deleteDraftAction}><input type="hidden" name="id" value={o.id} /><button className="btn-quiet text-danger">Delete draft</button></form></div>}
      {o.status === "quote_sent" && quote && <QuoteCard orderId={o.id} quote={{ id: quote.id, price: rupees(quote.price_paise), note: quote.note, until: when(quote.expires_at) }} />}
      {due && <PayCard s={s} user={u} o={o} due={due} />}
      {o.refund_due_paise > 0 && <section className="card"><h2>We will return {rupees(o.refund_due_paise)} to you</h2><p className="mt-1 text-mute">Send us your UPI ID on WhatsApp. The message is already written.</p>{refundChat && <a className="btn mt-4" href={refundChat} target="_blank" rel="noreferrer">Send my UPI ID on WhatsApp</a>}</section>}
      {o.status === "quote_requested" && quote && <p className="card">{quote.status === "declined" ? "You declined" : "This quote has expired:"} {rupees(quote.price_paise)}. We may send you a new price.</p>}
      {design && <section className="card"><h2>Check design version {design.version}</h2>{design.note && <p className="mt-1 whitespace-pre-line break-words">{design.note}</p>}{/\.(jpe?g|png|webp)$/i.test(design.file_name) && <a href={`/api/files/${design.file_id}`} className="mt-4 block overflow-hidden rounded-2xl bg-tint p-3"><img src={`/api/files/${design.file_id}?view`} alt={`Design version ${design.version}`} className="mx-auto max-h-[32rem] w-auto rounded" /></a>}<p className="my-3"><FileLink f={{ id: design.file_id, name: design.file_name, size: 0 }} /></p>
        <p className="mb-4 text-mute">Please check spelling, numbers and colours. We start work as soon as you approve.</p>
        <ActionForm prefix="design-" action={designAnswerAction} hidden={{ ...hidden, designId: design.id }} fields={[{ name: "feedback", label: "Changes you want", optional: true, rows: 2 }]} buttons={[{ name: "answer", value: "approve", label: "Approve design" }, { name: "answer", value: "changes", label: "Ask for changes", quiet: true }]} /></section>}
      {o.status === "design_approval" && !design && <p className="card">We have your changes and are preparing a new design.</p>}
      {x.results.length > 0 && <section className="card"><h2 className="mb-2">Finished files</h2><ul className="space-y-2">{x.results.map((f) => <li key={f.id}><FileLink f={f} /></li>)}</ul></section>}
      <OrderFacts o={o} events={x.events} invoices={invoices} invoiceBase={`/orders/${o.id}/invoice`} />
      <OrderBody o={o} />
      {older.length > 0 && <section className="card"><h2 className="mb-2">Earlier designs</h2><ul className="space-y-2">{older.map((d) => <li key={d.id}>Version {d.version}: <FileLink f={{ id: d.file_id, name: d.file_name, size: 0, status: d.file_status }} /> {{ approved: "Approved by you", changes: "You asked for changes", replaced: "Replaced", sent: "" }[d.status]}</li>)}</ul></section>}
      {!draft && o.status !== "cancelled" && <section className="card"><h2>{o.delivery_state === "collection" ? "Collection" : "Delivery"}</h2><p className="mb-4 mt-1 text-mute">{{ collection: "You collect this order from our shop in Sonwar.", requested: "We are working out the delivery charge.", priced: `Delivery costs ${rupees(o.delivery_paise ?? 0)}. `, confirmed: `Delivery is confirmed${o.delivery_paid_paise ? ` and ${rupees(o.delivery_paid_paise)} is paid` : ""}.` }[o.delivery_state]}{o.delivery_address && ` Address: ${o.delivery_address}`}</p>
        {active && o.delivery_state !== "confirmed" && !(o.delivery_state === "priced" && o.paid_claim_at) && <details><summary className="cursor-pointer font-medium">{o.delivery_state === "collection" ? "Ask for delivery" : "Change this"}</summary><div className="mt-4 max-w-lg"><ActionForm prefix="delivery-" action={deliveryAction} submit="Save" quiet hidden={hidden} fields={[{ name: "choice", label: "How you want it", options: [["delivery", "Deliver it"], ["collection", "I will collect it"]], value: "delivery" }, { name: "address", label: "Delivery address", rows: 2, value: o.delivery_address, hint: "Include a landmark and PIN code. We confirm the charge before sending." }]} /></div></details>}</section>}
      {!draft && <section className="card"><h2 className="mb-3">Messages</h2><Thread messages={x.messages} shop={false} /><ActionForm prefix="msg-" action={customerMessageAction} submit="Send message" hidden={hidden} fields={[{ name: "body", label: "Your message", rows: 3 }]} upload={{ label: "Attach files", max: 5, optional: true }} /></section>}
      {FULL_REFUND.includes(o.status) && !(due && o.paid_claim_at) && <details className="card"><summary className="cursor-pointer font-medium">Cancel this order</summary><p className="my-3 text-mute">{o.payment_status === "paid" ? `We return ${rupees(paid)} to you by UPI.` : due ? "If you have already paid, do not cancel. Tell us with the WhatsApp button above." : "Nothing has been charged."} This cannot be undone.</p>
        <ActionForm prefix="cancel-" action={cancelAction} submit="Cancel order" danger hidden={hidden} fields={[{ name: "reason", label: "Reason", optional: true }]} /></details>}
    </div></>;
}
