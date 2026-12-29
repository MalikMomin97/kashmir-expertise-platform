import QRCode from "qrcode";
import { rupees } from "@/lib/core/pricing";
import type { Settings } from "@/lib/core/settings";
import type { User } from "@/lib/core/types";
import { SHOP_SCANNER, SHOP_UPI, upiLink, whatsapp } from "@/lib/core/upi";

/** The shop's own UPI scanner. Payments go straight to the bank, so staff add the money to the wallet by hand. */
export async function UpiScanner({ s, user, paise }: { s: Settings; user: User; paise: number }) {
  const name = s.upiName || s.businessName, own = s.upiId === SHOP_UPI, link = own ? SHOP_SCANNER : upiLink(s.upiId, name, paise);
  const chat = whatsapp(s.phone, `Hello, I have paid ${paise ? rupees(paise) : "₹____"} by UPI. Please add it to my wallet.\nName: ${user.name}\nMobile: ${user.mobile}\nEmail: ${user.email}\n(Payment screenshot attached)`);
  return <><div className="flex flex-col items-center text-center">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={await QRCode.toDataURL(link, { margin: 2, width: 480 })} alt={`UPI scanner to pay ${name}`} width={240} height={240} className="rounded-lg border border-line" />
    <p className="mt-3 font-semibold">{name}</p><p className="break-all text-mute">{s.upiId}</p>{paise > 0 && <p className="mt-1">{own ? "Pay exactly" : "Amount"}: <span className="font-semibold tabular-nums">{rupees(paise)}</span></p>}</div>
    <a className="btn mt-4 w-full sm:hidden" href={link}>Pay with a UPI app</a>
    <ol className="my-5 list-decimal space-y-1.5 pl-5"><li>Scan with GPay, PhonePe, Paytm or any UPI app and pay.</li><li>Send us the payment screenshot{chat ? " on WhatsApp" : ""}.</li><li>We check it and add the money to your wallet.</li></ol>
    {chat && <a className="btn-quiet w-full" href={chat} target="_blank" rel="noreferrer">Send screenshot on WhatsApp</a>}</>;
}
