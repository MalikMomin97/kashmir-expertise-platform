import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import * as O from "../src/lib/core/orders.ts";
import * as F from "../src/lib/core/files.ts";
import { priceOrder } from "../src/lib/core/pricing.ts";
import { saveService } from "../src/lib/core/services.ts";
import { setup } from "./helpers.ts";
let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { t = await setup(); });
const input = (options: Record<string, string>, quantity: number | null = 1, width: number | null = null, height: number | null = null) => ({ options, quantity, width, height });
const cards = () => ({ id: randomUUID(), serviceId: t.svc("Visiting cards").id, notes: "", fileIds: [] as string[],
  input: input({ paper: "Premium 350 gsm", sides: "Two sides", finish: "Plain" }, 2), expectedPaise: 68000 as number | null });

test("pricing: fixed, area, minimum charge, quote and limits", () => {
  expect(priceOrder(t.svc("Visiting cards"), cards().input).paise).toBe(68000);
  const flex = t.svc("Flex banner"), o = { material: "Star flex", finish: "Eyelets" };
  expect(priceOrder(flex, input(o, 2, 6, 4.5)).paise).toBe(162000);
  expect(priceOrder(flex, input(o, 1, 1, 1)).paise).toBe(15000);
  expect(priceOrder(flex, input(o, 1)).errors).toHaveProperty("width");
  expect(priceOrder(t.svc("Sign and acrylic boards"), input({ size: "6x3", material: "Acrylic", install: "Needed" }))).toMatchObject({ errors: {}, paise: null });
  for (const q of [0, -1, 1.5, NaN, null, 501]) expect(priceOrder(t.svc("Plastic cards"), input({ sides: "One side" }, q)).errors).toHaveProperty("quantity");
});
test("P1-06 a price sent by the browser is never used", async () => {
  const u = await t.user();
  expect(await O.saveOrder(t.db, u, { ...cards(), expectedPaise: 1 }, true)).toMatchObject({ ok: false });
  expect((await O.listOrders(t.db, { userId: u })).total).toBe(0);
  const r = await O.saveOrder(t.db, u, cards(), true);
  expect(r.ok && (await O.getOrder(t.db, r.id, u))).toMatchObject({ status: "received", price_paise: 68000, payment_status: "paid" });
});
test("submitting twice makes one order", async () => {
  const u = await t.user(), c = cards();
  const r = await Promise.all([O.saveOrder(t.db, u, c, true), O.saveOrder(t.db, u, c, true)]);
  expect(r.every((x) => x.ok)).toBe(true);
  expect((await O.listOrders(t.db, { userId: u })).total).toBe(1);
});
test("P1-08 a draft keeps incomplete options and files, then submits", async () => {
  const u = await t.user(), c = cards();
  const b = await F.beginUpload(t.db, u, { name: "logo.png", size: 9, type: "image/png" });
  if (!b.ok) throw new Error();
  const save = (x: object, submit: boolean) => O.saveOrder(t.db, u, { ...c, ...x }, submit);
  expect((await save({ fileIds: [b.file.id] }, false)).ok).toBe(false); // still uploading
  await F.finishUpload(t.db, b.file, Buffer.from("\x89PNG\r\n\x1a\n0", "latin1"), 9);
  expect((await save({ fileIds: [b.file.id], input: input({ paper: "Premium 350 gsm" }, null), notes: "later" }, false)).ok).toBe(true);
  expect(await O.getOrder(t.db, c.id, u)).toMatchObject({ status: "draft", notes: "later", input: { quantity: null, options: { paper: "Premium 350 gsm" } }, files: [{ name: "logo.png" }] });
  expect((await O.listOrders(t.db, {})).rows.some((o) => o.id === c.id)).toBe(false); // owner does not see drafts
  expect((await save({ fileIds: [b.file.id] }, true)).ok).toBe(true);
  expect((await save({}, false)).ok).toBe(false);
  expect(await O.deleteDraft(t.db, u, c.id)).toBe(false);
});
test("P1-09 one customer cannot read, change or take files from another", async () => {
  const [a, b] = [await t.user(), await t.user()], c = cards();
  await O.saveOrder(t.db, a, c, false);
  expect(await O.getOrder(t.db, c.id, b)).toBeNull();
  expect((await O.saveOrder(t.db, b, c, true)).ok).toBe(false);
  expect(await O.deleteDraft(t.db, b, c.id)).toBe(false);
  expect((await O.getOrder(t.db, c.id, a))?.status).toBe("draft");
  const f = await F.beginUpload(t.db, a, { name: "x.pdf", size: 6, type: "application/pdf" });
  if (!f.ok) throw new Error();
  await F.finishUpload(t.db, f.file, Buffer.from("%PDF-1"), 6);
  expect((await O.saveOrder(t.db, b, { ...cards(), fileIds: [f.file.id] }, true)).ok).toBe(false);
});
test("P1-05 and P1-11 switching off stops orders; a price change keeps old orders", async () => {
  const u = await t.user(), s = t.svc("Letterheads");
  const c = () => ({ ...cards(), id: randomUUID(), serviceId: s.id, input: input({ paper: "90 gsm" }), expectedPaise: 35000 });
  const first = c();
  expect((await O.saveOrder(t.db, u, first, true)).ok).toBe(true);
  expect((await saveService(t.db, s.id, { ...s, pricing: { ...s.pricing, basePaise: 40000 } })).ok).toBe(true);
  expect(await O.saveOrder(t.db, u, c(), true)).toMatchObject({ ok: false, errors: { form: expect.stringContaining("changed") } });
  expect((await O.getOrder(t.db, first.id, u))?.price_paise).toBe(35000);
  await saveService(t.db, s.id, { ...s, active: false });
  expect((await O.saveOrder(t.db, u, c(), true)).ok).toBe(false);
});
test("P1-10 the owner finds orders by number, name and mobile; wildcards are literal", async () => {
  const u = await t.user({ name: "Zubair Findme", mobile: "7006001234" });
  const r = await O.saveOrder(t.db, u, cards(), true);
  if (!r.ok) throw new Error();
  for (const q of [`KE-${r.number}`, String(r.number), "findme", "7006001234"]) expect((await O.listOrders(t.db, { q })).rows.map((o) => o.id)).toEqual([r.id]);
  expect((await O.listOrders(t.db, { q: "%" })).total).toBe(0);
  expect((await O.listCustomers(t.db, "zubair")).rows[0]).toMatchObject({ orders: 1 });
});
test("P1-04 counts match the list", async () => {
  const u = await t.user();
  await O.saveOrder(t.db, u, cards(), true); await O.saveOrder(t.db, u, cards(), false);
  expect(await O.countByStatus(t.db, u)).toEqual({ received: 1, draft: 1 });
  expect((await O.listOrders(t.db, { userId: u, status: "draft" })).total).toBe(1);
});
test("P1-07 wrong types, disguised files and large files are refused", async () => {
  const u = await t.user();
  expect((await F.beginUpload(t.db, u, { name: "a.exe", size: 5, type: "application/x-msdownload" })).ok).toBe(false);
  expect((await F.beginUpload(t.db, u, { name: "a.pdf", size: F.MAX_BYTES + 1, type: "application/pdf" })).ok).toBe(false);
  const b = await F.beginUpload(t.db, u, { name: "../a.png", size: 5, type: "image/png" });
  if (!b.ok) throw new Error();
  expect(b.file.name).toBe(".._a.png");
  expect((await F.finishUpload(t.db, b.file, Buffer.from("<html>"), 6)).ok).toBe(false);
  expect((await F.finishUpload(t.db, b.file, Buffer.from("\x89PNG\r\n\x1a\n0", "latin1"), F.MAX_BYTES + 1)).ok).toBe(false);
});
test("service editor refuses broken setups", async () => {
  const s = t.svc("Plastic cards");
  expect((await saveService(t.db, s.id, { ...s, pricing: { ...s.pricing, basePaise: -1 } })).ok).toBe(false);
  expect((await saveService(t.db, s.id, { ...s, pricing: { ...s.pricing, basePaise: 0 } })).ok).toBe(false);
  expect((await saveService(t.db, s.id, { ...s, fields: [{ ...s.fields[0], options: [] }] })).ok).toBe(false);
});
