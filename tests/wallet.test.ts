import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import * as O from "../src/lib/core/orders.ts";
import * as W from "../src/lib/core/wallet.ts";
import * as Qt from "../src/lib/core/quotes.ts";
import { setup } from "./helpers.ts";
const LIM = { topupMin: 10000, topupMax: 5000000 };
let t: Awaited<ReturnType<typeof setup>>, owner: string;
beforeAll(async () => { t = await setup(); owner = await t.user({ name: "Owner Name" }, "owner"); });
// P2-01, checked over everything the tests did: balance = sum of entries, and every running balance is right.
afterAll(async () => {
  expect(await t.db.query("select u.id from users u left join wallet_entries e on e.user_id=u.id group by u.id having u.wallet_paise <> coalesce(sum(e.amount_paise),0)")).toEqual([]);
  expect(await t.db.query("select id from (select id, balance_after, sum(amount_paise) over (partition by user_id order by id) s from wallet_entries) x where s <> balance_after")).toEqual([]);
});
const card = (id = randomUUID()) => ({ id, serviceId: t.svc("Plastic cards").id, notes: "", fileIds: [], input: { quantity: 10, width: null, height: null, options: { sides: "One side" } }, expectedPaise: 60000 });
const board = (id = randomUUID()) => ({ ...card(id), serviceId: t.svc("Sign and acrylic boards").id, input: { quantity: 1, width: null, height: null, options: { size: "6x3", material: "Acrylic", install: "Needed" } }, expectedPaise: null });
const bal = (u: string) => W.balance(t.db, u);
const today = (add = 0) => new Date(Date.now() + 19800000 + add * 86400000).toISOString().slice(0, 10);
const place = async (u: string) => { const c = card(); const r = await O.saveOrder(t.db, u, c, true); expect(r.ok).toBe(true); return c.id; };
const quoted = async (u: string, price = "5000") => {
  const b = board();
  expect((await O.saveOrder(t.db, u, b, true)).ok).toBe(true);
  expect(await Qt.sendQuote(t.db, owner, { orderId: b.id, price, note: "Includes fitting", validUntil: today(3) })).toEqual({ ok: true });
  return { id: b.id, quote: (await Qt.latestQuote(t.db, b.id))!.id };
};

test("P2-02 a top-up credits once, even when confirmed many times at once", async () => {
  const u = await t.user({}, "customer", 0);
  for (const a of ["", "abc", "99.99", "50001", "-500", "1e3"]) expect((await W.startTopup(t.db, u, a, LIM)).ok).toBe(false);
  const s = await W.startTopup(t.db, u, "1,250.50", LIM);
  if (!s.ok) throw new Error();
  const other = await t.user();
  expect((await W.settleTopup(t.db, s.id, other, true)).ok).toBe(false);
  await Promise.all(Array.from({ length: 5 }, () => W.settleTopup(t.db, s.id, u, true)));
  expect(await W.settleTopup(t.db, s.id, u, false)).toEqual({ ok: true, status: "paid" });
  expect(await bal(u)).toBe(125050);
});
test("P2-02 failed and expired top-ups add nothing", async () => {
  const u = await t.user({}, "customer", 0);
  const a = await W.startTopup(t.db, u, "500", LIM), b = await W.startTopup(t.db, u, "500", LIM);
  if (!a.ok || !b.ok) throw new Error();
  expect(await W.settleTopup(t.db, a.id, u, false)).toEqual({ ok: true, status: "failed" });
  expect(await W.settleTopup(t.db, a.id, u, true)).toEqual({ ok: true, status: "failed" });
  await t.db.query("update topups set expires_at=now() - interval '1 second' where id=$1", [b.id]);
  expect(await W.settleTopup(t.db, b.id, u, true)).toEqual({ ok: true, status: "expired" });
  expect(await bal(u)).toBe(0);
});
test("P2-03 and P2-05 submitting many times at once charges once", async () => {
  const u = await t.user({}, "customer", 1000), c = card();
  const r = await Promise.all(Array.from({ length: 4 }, () => O.saveOrder(t.db, u, c, true)));
  expect(r.every((x) => x.ok)).toBe(true);
  expect(await bal(u)).toBe(40000);
  expect((await W.ledger(t.db, { userId: u, type: "charge" })).total).toBe(1);
});
test("P2-04 a low balance keeps a draft, charges nothing, and works after a top-up", async () => {
  const u = await t.user({}, "customer", 200), c = card();
  expect(await O.saveOrder(t.db, u, c, true)).toEqual({ ok: false, errors: {}, shortPaise: 40000 });
  expect(await O.getOrder(t.db, c.id, u)).toMatchObject({ status: "draft", payment_status: "unpaid", submitted_at: null });
  expect(await bal(u)).toBe(20000);
  await t.fund(u, 400);
  expect((await O.saveOrder(t.db, u, c, true)).ok).toBe(true);
  expect(await bal(u)).toBe(0);
});
test("two different orders cannot both spend the same money", async () => {
  const u = await t.user({}, "customer", 700);
  const r = await Promise.all([O.saveOrder(t.db, u, card(), true), O.saveOrder(t.db, u, card(), true)]);
  expect(r.filter((x) => x.ok).length).toBe(1);
  expect(await bal(u)).toBe(10000);
});
test("P2-06 and P2-07 accepting a quote charges once at the quoted price", async () => {
  const u = await t.user({}, "customer", 6000), q = await quoted(u);
  expect(await O.getOrder(t.db, q.id, u)).toMatchObject({ status: "quote_sent", price_paise: null });
  expect((await Qt.answerQuote(t.db, await t.user(), q.id, q.quote, true)).ok).toBe(false);
  await Promise.all([Qt.answerQuote(t.db, u, q.id, q.quote, true), Qt.answerQuote(t.db, u, q.id, q.quote, true)]);
  expect(await O.getOrder(t.db, q.id, u)).toMatchObject({ status: "received", price_paise: 500000, payment_status: "paid" });
  expect(await bal(u)).toBe(100000);
  expect((await Qt.sendQuote(t.db, owner, { orderId: q.id, price: "1", note: "", validUntil: today(1) })).ok).toBe(false);
});
test("P2-07 replaced, expired and unaffordable quotes cannot be accepted", async () => {
  const u = await t.user({}, "customer", 1000), q = await quoted(u);
  expect(await Qt.answerQuote(t.db, u, q.id, q.quote, true)).toMatchObject({ ok: false, shortPaise: 400000 });
  expect((await O.getOrder(t.db, q.id, u))?.status).toBe("quote_sent");
  await Qt.sendQuote(t.db, owner, { orderId: q.id, price: "900", note: "", validUntil: today() });
  expect((await Qt.answerQuote(t.db, u, q.id, q.quote, true)).ok).toBe(false);
  const now = (await Qt.latestQuote(t.db, q.id))!;
  await t.db.query("update quotes set expires_at=now() - interval '1 second' where id=$1", [now.id]);
  expect((await Qt.answerQuote(t.db, u, q.id, now.id, true)).ok).toBe(false);
  expect((await O.getOrder(t.db, q.id, u))?.status).toBe("quote_requested");
  expect((await Qt.latestQuote(t.db, q.id))?.status).toBe("expired");
  expect(await bal(u)).toBe(100000);
});
test("P2-07 declining lets the shop quote again; bad quotes are refused", async () => {
  const u = await t.user(), q = await quoted(u);
  expect((await Qt.answerQuote(t.db, u, q.id, q.quote, false)).ok).toBe(true);
  expect((await O.getOrder(t.db, q.id, u))?.status).toBe("quote_requested");
  const s = (o: object) => Qt.sendQuote(t.db, owner, { orderId: q.id, price: "100", note: "", validUntil: today(1), ...o });
  for (const o of [{ price: "0" }, { price: "x" }, { validUntil: today(-1) }, { validUntil: today(200) }, { validUntil: "" }]) expect((await s(o)).ok).toBe(false);
  expect((await s({})).ok).toBe(true);
});
test("P2-08 a customer cancel refunds in full, once", async () => {
  const u = await t.user({}, "customer", 1000), id = await place(u), me = { by: "customer" as const, userId: u };
  expect((await Qt.cancelOrder(t.db, { by: "customer", userId: await t.user() }, { orderId: id, reason: "" })).ok).toBe(false);
  const r = await Promise.all([1, 2, 3].map(() => Qt.cancelOrder(t.db, me, { orderId: id, reason: "" })));
  expect(r.filter((x) => x.ok).length).toBe(1);
  expect(await bal(u)).toBe(100000);
  expect(await O.getOrder(t.db, id, u)).toMatchObject({ status: "cancelled", payment_status: "refunded", refunded_paise: 60000, cancelled_by: "customer" });
});
test("P2-08 once work starts only the shop cancels, never refunding more than was paid", async () => {
  const u = await t.user({}, "customer", 1000), id = await place(u), shop = { by: "shop" as const, userId: owner };
  await t.db.query("update orders set status='in_progress' where id=$1", [id]);
  expect((await Qt.cancelOrder(t.db, { by: "customer", userId: u }, { orderId: id, reason: "" })).ok).toBe(false);
  for (const refund of ["600.01", "", "-5"]) expect(await Qt.cancelOrder(t.db, shop, { orderId: id, reason: "Out of stock", refund })).toMatchObject({ ok: false, errors: { refund: expect.anything() } });
  expect((await Qt.cancelOrder(t.db, shop, { orderId: id, reason: "", refund: "100" })).ok).toBe(false);
  expect(await Qt.cancelOrder(t.db, shop, { orderId: id, reason: "Out of stock", refund: "250" })).toEqual({ ok: true, refunded: 25000 });
  expect(await O.getOrder(t.db, id, u)).toMatchObject({ payment_status: "partly_refunded", refunded_paise: 25000 });
  expect(await bal(u)).toBe(65000);
});
test("an unpaid Phase 1 order can be cancelled without inventing a refund", async () => {
  const u = await t.user({}, "customer", 0), c = card();
  await O.saveOrder(t.db, u, c, false);
  await t.db.query("update orders set status='received' where id=$1", [c.id]);
  expect(await Qt.cancelOrder(t.db, { by: "customer", userId: u }, { orderId: c.id, reason: "" })).toEqual({ ok: true, refunded: 0 });
  expect(await bal(u)).toBe(0);
});
test("P2-09 adjustments need a reason, record who, count once, and cannot overdraw", async () => {
  const u = await t.user({}, "customer", 0);
  const adj = (o: object) => W.adjustWallet(t.db, owner, { userId: u, requestId: randomUUID(), direction: "credit", amount: "300", reason: "Paid cash at shop", ...o });
  expect(await adj({ reason: " " })).toMatchObject({ errors: { reason: expect.anything() } });
  const requestId = randomUUID();
  await Promise.all([adj({ requestId }), adj({ requestId })]);
  expect(await bal(u)).toBe(30000);
  expect(await adj({ direction: "debit", amount: "300.01" })).toMatchObject({ errors: { amount: expect.anything() } });
  expect((await adj({ direction: "debit", amount: "100" })).ok).toBe(true);
  expect((await W.ledger(t.db, { userId: u })).rows.map((e) => [e.amount_paise, e.balance_after, e.staff])).toEqual([[-10000, 20000, "Owner Name"], [30000, 30000, "Owner Name"]]);
  expect((await adj({ userId: owner })).ok).toBe(false);
});
test("wallet entries cannot be edited or deleted, even directly in the database", async () => {
  await expect(t.db.query("update wallet_entries set amount_paise=1")).rejects.toThrow("cannot be changed");
  await expect(t.db.query("delete from wallet_entries")).rejects.toThrow("cannot be changed");
});
test("P2-10 filters use Indian days and the CSV is safe to open", async () => {
  const u = await t.user({}, "customer", 500);
  await W.adjustWallet(t.db, owner, { userId: u, requestId: randomUUID(), direction: "credit", amount: "1", reason: '=HYPERLINK("x")' });
  const f = (o: object) => W.ledger(t.db, { userId: u, ...o }).then((r) => r.total);
  expect([await f({}), await f({ type: "topup" }), await f({ from: today(), to: today() }), await f({ to: today(-1) }), await f({ from: today(1) }), await f({ from: "junk", type: "junk" })]).toEqual([2, 1, 2, 0, 0, 2]);
  const csv = await W.ledgerCsv(t.db, { userId: u, type: "manual_credit" }, false);
  expect(csv).toContain(`"'=HYPERLINK(""x"")",1.00,501.00`);
  expect(csv.trim().split("\r\n").length).toBe(2);
  expect(csv).not.toContain("Owner Name");
});
