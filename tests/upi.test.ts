import { expect, test } from "vitest";
import { getSettings, saveSettings } from "../src/lib/core/settings.ts";
import { SHOP_UPI, paidMessage, upiLink, whatsapp } from "../src/lib/core/upi.ts";
import { setup } from "./helpers.ts";
test("the scanner carries the UPI ID, the name and the exact amount", () => {
  expect(upiLink("shop.1@okaxis", "A & B Print", 123405)).toBe("upi://pay?pa=shop.1@okaxis&pn=A%20%26%20B%20Print&cu=INR&am=1234.05");
  expect(upiLink("shop@upi", "Shop")).not.toContain("am=");
});
test("the WhatsApp link needs a real number", () => {
  expect(whatsapp("+91 80825 90076", "Hi ₹5")).toBe("https://wa.me/918082590076?text=Hi%20%E2%82%B95");
  expect(whatsapp("080825 90076", "x")).toContain("/918082590076?");
  expect(whatsapp("", "x")).toBeNull();
});
test("the shop scanner shows without any setup", async () => { expect((await getSettings((await setup()).db)).upiId).toBe(SHOP_UPI); });
test("a wrong UPI ID is refused, a right one is saved and can be cleared", async () => {
  const t = await setup(), owner = await t.user({}, "owner"), now = await getSettings(t.db), form = { ...now };
  for (const upiId of ["name", "name@", "@okaxis", "a b@okaxis", "me@mail.com"]) expect(await saveSettings(t.db, owner, { ...form, upiId })).toMatchObject({ ok: false, errors: { upiId: expect.any(String) } });
  expect((await saveSettings(t.db, owner, { ...form, upiId: " shop@okaxis " })).ok).toBe(true);
  expect((await getSettings(t.db)).upiId).toBe("shop@okaxis");
  expect((await saveSettings(t.db, owner, { ...form, upiId: "" })).ok).toBe(true);
  expect((await getSettings(t.db)).upiId).toBe("");
});
test("the message after paying names the order, the amount and the customer", () => {
  const m = paidMessage("Kashmir Expertise", { name: "Aamir", mobile: "9000000001" }, { number: 1009, service_name: "Plastic cards" }, 60000);
  for (const x of ["Hello Kashmir Expertise, I have paid ₹600 by UPI for my order.", "Order: KE-1009", "Service: Plastic cards", "Name: Aamir", "Mobile: 9000000001", "screenshot"]) expect(m).toContain(x);
  expect(m.toLowerCase()).not.toContain("wallet");
});
