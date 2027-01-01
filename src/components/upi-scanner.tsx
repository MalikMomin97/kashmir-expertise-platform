import QRCode from "qrcode";
import { PaidButton } from "./paid-button";
import { rupees } from "@/lib/core/pricing";
import type { Settings } from "@/lib/core/settings";
import type { Order, User } from "@/lib/core/types";
import { SHOP_SCANNER, SHOP_UPI, paidMessage, upiLink, whatsapp } from "@/lib/core/upi";

/** What to pay for one order and how. Money goes straight to the shop's bank, so staff confirm it by hand. */
export async function PayCard({ s, user, o, due }: { s: Settings; user: User; o: Order; due: { type: "charge" | "delivery_charge"; paise: number } }) {
  const delivery = due.type === "delivery_charge", amount = rupees(due.paise), chat = whatsapp(s.phone, paidMessage(s.businessName, user, o, due.paise, delivery));
  if (o.paid_claim_at) return <section className="card"><h2>We are checking your payment</h2><p className="mt-1 text-mute">Thank you. You told us you paid {amount}{delivery && " for delivery"}. You do not need to pay again. {delivery ? "We will confirm it here." : "Work starts when we have confirmed it."}</p>
    {chat && <a className="btn-quiet mt-4" href={chat} target="_blank" rel="noreferrer">Send the screenshot again</a>}</section>;
  const name = s.upiName || s.businessName, own = s.upiId === SHOP_UPI, link = own ? SHOP_SCANNER : upiLink(s.upiId, name, due.paise);
  return <section className="card"><h2>{delivery ? `Pay ${amount} for delivery` : `Pay ${amount} to start this order`}</h2>
    {!s.upiId ? <p className="mt-1 text-mute">Please pay at our shop, or call us on {s.phone}.</p> : <div className="mt-4 grid items-center gap-6 md:grid-cols-[auto_1fr]">
      <div className="flex flex-col items-center text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={await QRCode.toDataURL(link, { margin: 2, width: 480 })} alt={`UPI scanner to pay ${name}`} width={220} height={220} className="rounded-lg border border-line" />
        <p className="mt-2 font-semibold">{name}</p><p className="break-all text-sm text-mute">{s.upiId}</p></div>
      <div><p>Pay exactly</p><p className="num text-[2.5rem]">{amount}</p>
        <ol className="my-4 list-decimal space-y-1.5 pl-5"><li>Scan with GPay, PhonePe, Paytm or any UPI app and pay.</li><li>Tap the button below{chat ? " and send us the payment screenshot on WhatsApp. The message is already written" : ""}.</li><li>We check the payment{delivery ? "" : " and start your order"}.</li></ol>
        <div className="max-w-md space-y-2"><a className="btn btn-dark w-full sm:hidden" href={link}>Open my UPI app</a><PaidButton id={o.id} chat={chat} /></div></div></div>}</section>;
}
