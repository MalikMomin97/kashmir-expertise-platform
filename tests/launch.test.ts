import { createHmac, randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import * as G from "../src/lib/core/gateway.ts";
import * as I from "../src/lib/core/invoices.ts";
import * as O from "../src/lib/core/orders.ts";
import * as F from "../src/lib/core/files.ts";
import * as V from "../src/lib/core/visits.ts";
import { saveSettings, getSettings } from "../src/lib/core/settings.ts";
import { listServices, saveService } from "../src/lib/core/services.ts";
import { balance, startTopup } from "../src/lib/core/wallet.ts";
import { setup } from "./helpers.ts";
let t: Awaited<ReturnType<typeof setup>>, owner: string;
beforeAll(async () => { t = await setup(); owner = await t.user({ name: "Owner Name" }, "owner"); });
const LIM = { topupMin: 10000, topupMax: 5000000 };
const day = (n = 0) => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
const topup = async (u: string, rupees = "500") => {
  const s = await startTopup(t.db, u, rupees, LIM, "razorpay"); if (!s.ok) throw new Error();
  const order = `order_${s.id.slice(0, 8)}`;
  await t.db.query("update topups set gateway_order_id=$2 where id=$1", [s.id, order]);
  return { id: s.id, order };
};
const pay = (order: string | null, o: Partial<G.Payment> = {}): G.Payment => ({ id: `pay_${randomUUID().slice(0, 8)}`, order_id: order, amount: 50000, currency: "INR", status: "captured", captured: true, created_at: Math.floor(Date.now() / 1000), ...o });

test("P4-01 and P4-02 only a captured, matching payment credits, exactly once, even late", async () => {
  const u = await t.user({}, "customer", 0), a = await topup(u), p = pay(a.order);
  for (const bad of [{ status: "authorized", captured: false }, { status: "failed", captured: false }]) expect(await G.creditPayment(t.db, { ...p, ...bad })).toBe("ignored");
  for (const bad of [{ amount: 1 }, { currency: "USD" }]) expect(await G.creditPayment(t.db, { ...p, ...bad })).toBe("mismatch");
  expect(await G.creditPayment(t.db, pay("order_other"))).toBe("unknown");
  await t.db.query("update topups set status='expired' where id=$1", [a.id]);
  const r = await Promise.all(Array.from({ length: 5 }, () => G.creditPayment(t.db, p)));
  expect(r.sort()).toEqual(["already", "already", "already", "already", "credited"]);
  expect(await G.creditPayment(t.db, pay(a.order))).toBe("mismatch"); // a second payment for one top-up
  expect(await balance(t.db, u)).toBe(50000);
});
test("webhook signatures: right secret and untouched body only", () => {
  const raw = '{"event":"payment.captured"}', sig = createHmac("sha256", "s3cret").update(raw).digest("hex");
  expect([G.validSignature(raw, sig, "s3cret"), G.validSignature(raw + " ", sig, "s3cret"), G.validSignature(raw, sig, "other"), G.validSignature(raw, null, "s3cret"), G.validSignature(raw, "é".repeat(32), "s3cret")]).toEqual([true, false, false, false, false]);
});
test("the Razorpay client sends what the API documents and reads every page", async () => {
  const calls: any[] = [];
  const fake = (async (url: string, o: any) => {
    calls.push([o.method, url, o.headers.Authorization, o.body && JSON.parse(o.body)]);
    if (url.endsWith("/orders")) return Response.json({ id: "order_1" });
    const skip = Number(new URL(url).searchParams.get("skip"));
    return Response.json({ items: Array.from({ length: skip ? 20 : 100 }, () => pay(null)) });
  }) as unknown as typeof fetch;
  const g = G.razorpay("key", "sec", fake), id = randomUUID();
  expect(await g.createOrder(50000, id)).toBe("order_1");
  expect(calls[0]).toEqual(["POST", "https://api.razorpay.com/v1/orders", `Basic ${btoa("key:sec")}`, { amount: 50000, currency: "INR", receipt: id.replaceAll("-", ""), notes: { topup: id } }]);
  expect(calls[0][3].receipt.length).toBeLessThanOrEqual(40);
  expect((await g.payments(1, 2)).length).toBe(120);
  await expect(G.razorpay("k", "s", (async () => Response.json({ error: { description: "bad key" } }, { status: 401 })) as any).orderPayments("x")).rejects.toThrow("bad key");
});
test("P4-04 the daily check finds and fixes missed payments and lists the rest", async () => {
  const u = await t.user({}, "customer", 0), [ok, missed, ghost] = [await topup(u), await topup(u), await topup(u)];
  const p = [pay(ok.order), pay(missed.order), pay(null), pay("x", { status: "failed", captured: false })], lost = pay(ghost.order);
  await G.creditPayment(t.db, p[0]); await G.creditPayment(t.db, lost);
  await t.db.query("update topups set gateway_paid_at=null where gateway_payment_id not in ($1,$2)", [p[0].id, lost.id]);
  const r = await G.checkDay(t.db, { payments: async () => p }, day());
  expect(r).toMatchObject({ payments: 3, matched: 2 });
  expect(r.differences.map((d) => d.payment).sort()).toEqual([p[1].id, p[2].id, lost.id].sort());
  expect(await balance(t.db, u)).toBe(150000);
  expect((await G.checkDay(t.db, { payments: async () => [p[0], p[1], lost] }, day())).differences).toEqual([]);
});
test("P4-03 and settings: limits, GST needs a GSTIN, changes are logged", async () => {
  const s = await getSettings(t.db), form = { ...s, topupMin: "200", topupMax: "8000", gstRate: "0" };
  expect((await saveSettings(t.db, owner, { ...form, topupMin: "9000" })).ok).toBe(false);
  expect((await saveSettings(t.db, owner, { ...form, gstRate: "18" })).ok).toBe(false);
  expect((await saveSettings(t.db, owner, { ...form, gstin: "wrong" })).ok).toBe(false);
  expect((await saveSettings(t.db, owner, form)).ok).toBe(true);
  expect(await getSettings(t.db)).toMatchObject({ topupMin: 20000, topupMax: 800000 });
  expect((await startTopup(t.db, await t.user(), "150", await getSettings(t.db))).ok).toBe(false);
});
test("P4-05 invoices have no gaps, even when an order fails, and GST adds up", async () => {
  const u = await t.user({}, "customer", 1300), s = t.svc("Plastic cards");
  const c = () => ({ id: randomUUID(), serviceId: s.id, notes: "", fileIds: [], input: { quantity: 10, width: null, height: null, options: { sides: "One side" } }, expectedPaise: 60000 });
  const orders = [c(), c(), c()], r = [];
  for (const o of orders) r.push((await O.saveOrder(t.db, u, o, true)).ok);
  expect(r).toEqual([true, true, false]);
  await t.fund(u, 600);
  await saveSettings(t.db, owner, { ...(await getSettings(t.db)), topupMin: "100", topupMax: "9000", gstin: "01ABCDE1234F1Z5", gstRate: "18" });
  expect((await O.saveOrder(t.db, u, orders[2], true)).ok).toBe(true);
  const nums = (await t.db.query("select number from invoices order by number")).map((x) => Number(x.number.split("/")[2]));
  expect(nums).toEqual(nums.map((_, i) => i + 1));
  const [inv] = await I.orderInvoices(t.db, orders[2].id), g = inv.details.gst!;
  expect(inv.number.length).toBeLessThanOrEqual(16);
  expect([g.taxable, g.cgst, g.sgst]).toEqual([50847, 4576, 4577]);
  expect(g.taxable + g.cgst + g.sgst).toBe(60000);
  expect((await I.orderInvoices(t.db, orders[0].id))[0].details.gst).toBeNull();
  expect([I.financialYear(new Date("2027-03-31T18:29:00Z")), I.financialYear(new Date("2027-03-31T18:31:00Z"))]).toEqual(["26-27", "27-28"]);
});
test("P5: CSC services cannot go live without a recorded approval, even in the database", async () => {
  const pan = (await listServices(t.db, false)).find((s) => s.name === "New PAN card")!;
  expect(pan.active).toBe(false);
  expect((await saveService(t.db, pan.id, { ...pan, active: true })).ok).toBe(false);
  await expect(t.db.query("update services set active=true where id=$1", [pan.id])).rejects.toThrow();
  await expect(t.db.query("update visit_services set active=true")).rejects.toThrow();
});
test("P5-03 a PAN request needs every document and consent, which is recorded", async () => {
  const pan = (await listServices(t.db, false)).find((s) => s.name === "New PAN card")!, u = await t.user();
  expect((await saveService(t.db, pan.id, { ...pan, active: true, approval_ref: "Agency agreement 12, 1 Jan 2027" }, owner)).ok).toBe(true);
  const file = async () => { const b = await F.beginUpload(t.db, u, { name: "a.pdf", size: 6, type: "application/pdf" }); if (!b.ok) throw new Error(); await F.finishUpload(t.db, b.file, Buffer.from("%PDF-1"), 6); return b.file.id; };
  const docs: Record<string, string> = {}; for (const d of pan.documents) docs[d.key] = await file();
  const o = { id: randomUUID(), serviceId: pan.id, notes: "", fileIds: [], docs, consent: true, input: { quantity: 1, width: null, height: null, options: { name: "Asha", print: "Asha", dob: "1 Jan 2000", father: "Bilal" } }, expectedPaise: 15000 };
  const { birth, ...noBirth } = docs;
  expect(await O.saveOrder(t.db, u, { ...o, docs: noBirth }, true)).toMatchObject({ ok: false, errors: { "doc-birth": expect.anything() } });
  expect(await O.saveOrder(t.db, u, { ...o, consent: false }, true)).toMatchObject({ ok: false, errors: { consent: expect.anything() } });
  expect((await O.saveOrder(t.db, u, o, true)).ok).toBe(true);
  const saved = (await O.getOrder(t.db, o.id, u))!;
  expect(saved.consent_text).toBe(pan.consent_text); expect(saved.consent_at).not.toBeNull();
  expect(saved.files.map((f) => f.doc_key).sort()).toEqual(Object.keys(docs).sort());
});
test("P5-01 and P5-02 visits: slots, limits, and the last place goes to one person", async () => {
  const [s] = await V.listVisitServices(t.db, false), us = [await t.user(), await t.user(), await t.user()];
  expect((await V.saveVisitService(t.db, owner, s.id, { description: "", documents: "Photo ID", approval: "", active: true })).ok).toBe(false);
  expect((await V.saveVisitService(t.db, owner, s.id, { description: "", documents: "Photo ID\n\nAddress proof", approval: "CSC letter, 1 Jan 2027", active: true })).ok).toBe(true);
  const slots = { date: day(1), from: "10:00", to: "11:15", minutes: 30, capacity: 1 };
  expect(await V.addSlots(t.db, owner, slots)).toEqual({ ok: true, added: 2 });
  expect(await V.addSlots(t.db, owner, slots)).toEqual({ ok: true, added: 0 });
  expect((await V.addSlots(t.db, owner, { ...slots, date: day(-1) })).ok).toBe(false);
  const [a, b] = await V.listSlots(t.db, true);
  expect((await Promise.all(us.map((u) => V.book(t.db, u, s.id, a.id)))).filter((r) => r.ok).length).toBe(1);
  expect((await V.listSlots(t.db, true)).map((x) => x.id)).toEqual([b.id]);
  await V.changeSlot(t.db, b.id, false, 1);
  expect((await V.book(t.db, us[0], s.id, b.id)).ok).toBe(false);
  const [bk] = await V.listBookings(t.db, null);
  expect((await V.setBooking(t.db, { id: us.find((u) => u !== bk.user_id)!, shop: false }, bk.id, "cancelled")).ok).toBe(false);
  expect((await V.setBooking(t.db, { id: bk.user_id, shop: false }, bk.id, "attended")).ok).toBe(false);
  expect((await V.setBooking(t.db, { id: bk.user_id, shop: false }, bk.id, "cancelled")).ok).toBe(true);
  expect((await V.listSlots(t.db, true)).map((x) => x.id)).toEqual([a.id]);
});
