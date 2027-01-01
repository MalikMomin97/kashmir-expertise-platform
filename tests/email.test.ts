import { expect, test } from "vitest";
import { confirmMail, inviteMail, mailHtml, mailText, paidMail, resetMail } from "../src/lib/core/email.ts";
const shop = { businessName: "Kashmir Expertise", address: "Sonwar, Srinagar", phone: "+91 80000 00000", email: "shop@example.com" };
const link = "https://example.com/verify-email?token=abc_-1";

test("both versions of each email carry the link, the time limit and the shop", () => {
  for (const m of [confirmMail("Aa", link), inviteMail("Aa", link, true), inviteMail("Aa", link, false), resetMail("Aa", link)])
    for (const out of [mailHtml(m, shop), mailText(m, shop)]) for (const x of ["Hello Aa,", link, m.lasts ?? "one hour", m.button, shop.businessName, shop.address]) expect(out).toContain(x);
  expect(inviteMail("Aa", link, true).text).toContain("staff"); expect(inviteMail("Aa", link, false).text).not.toContain("staff");
});
test("a name cannot put its own HTML into an email", () => {
  const html = mailHtml(resetMail(`<a href="https://bad.example">Click</a>`, link), shop);
  expect(html).not.toContain("<a href=\"https://bad.example\"");
  expect(html).toContain("&#60;a href=&#34;https://bad.example&#34;&#62;");
});
test("the designed email shows a button, not the web address", () => {
  const html = mailHtml(resetMail("Aa", link), shop);
  expect(html.split(link).length - 1).toBe(1); // only inside the button
  expect(html.replace(/<[^>]*>/g, "")).not.toContain("https://");
});
test("the payment email to the shop has the order details and no time limit", () => {
  const m = paidMail("Kashmir Expertise", { orderId: "x", number: 1009, service: "Cards <b>", paise: 60000, delivery: false, name: "Aamir", mobile: "9000000001", email: "a@example.com" }, link);
  for (const out of [mailHtml(m, shop), mailText(m, shop)]) { for (const x of ["KE-1009", "₹600", "Aamir", "9000000001", "a@example.com", "WhatsApp", link]) expect(out).toContain(x); expect(out).not.toContain("This works once"); }
  expect(mailHtml(m, shop)).not.toContain("<b>");
});
