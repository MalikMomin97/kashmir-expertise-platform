import { rupees } from "./pricing.ts";
/** The shop's own Google Pay business scanner, exactly as printed on its card. Changing any part could stop some apps accepting it. */
export const SHOP_UPI = "8082590076@okbizaxis";
export const SHOP_SCANNER = `upi://pay?pa=${SHOP_UPI}&pn=Kashmir%20Expertise&mc=5732&aid=uGICAgMDw1uGKTg&ver=01&mode=01&tr=BCR2DN4TZD6MHJDV`;

/** The text inside a UPI scanner. Any UPI app opens it with the shop, and the amount if there is one, filled in. */
export const upiLink = (id: string, name: string, paise = 0) =>
  `upi://pay?pa=${encodeURIComponent(id).replace("%40", "@")}&pn=${encodeURIComponent(name)}&cu=INR${paise > 0 ? `&am=${(paise / 100).toFixed(2)}` : ""}`;
/** What the customer sends after paying. It names the order, so staff know at once what the screenshot is for. */
export const paidMessage = (shop: string, u: { name: string; mobile: string }, o: { number: number; service_name: string }, paise: number, delivery = false) =>
  `Hello ${shop}, I have paid ${rupees(paise)} by UPI for ${delivery ? "delivery of " : ""}my order.\n\nOrder: KE-${o.number}\nService: ${o.service_name}\nName: ${u.name}\nMobile: ${u.mobile}\n\nPayment screenshot is attached. Please confirm.`;
export const refundMessage = (shop: string, u: { name: string; mobile: string }, o: { number: number }, paise: number) =>
  `Hello ${shop}, my order KE-${o.number} was cancelled. Please return ${rupees(paise)} to my UPI ID: \n\nName: ${u.name}\nMobile: ${u.mobile}`;
/** A WhatsApp chat with the shop, with the message already typed. Null when the shop's phone is not a usable number. */
export function whatsapp(phone: string, text: string) {
  const d = phone.replace(/\D/g, "").replace(/^0+/, ""), n = d.length === 10 ? `91${d}` : d;
  return n.length >= 11 && n.length <= 15 ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}
