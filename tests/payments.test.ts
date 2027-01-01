import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import { orderInvoices } from "../src/lib/core/invoices.ts";
import * as N from "../src/lib/core/notices.ts";
import * as O from "../src/lib/core/orders.ts";
import * as P from "../src/lib/core/payments.ts";
import * as Qt from "../src/lib/core/quotes.ts";
import { addStaff } from "../src/lib/core/staff.ts";
import * as X from "../src/lib/core/workflow.ts";
import { setup } from "./helpers.ts";
let t: Awaited<ReturnType<typeof setup>>, owner: string;
beforeAll(async () => { t = await setup(); owner = await t.user({ name: "Owner Name" }, "owner"); });
const card = (id = randomUUID()) => ({ id, serviceId: t.svc("Plastic cards").id, notes: "", fileIds: [], input: { quantity: 10, width: null, height: null, options: { sides: "One side" } }, expectedPaise: 60000 });
const board = (id = randomUUID()) => ({ ...card(id), serviceId: t.svc("Sign and acrylic boards").id, input: { quantity: 1, width: null, height: null, options: { size: "6x3", material: "Acrylic", install: "Needed" } }, expectedPaise: null });
const today = (add = 0) => new Date(Date.now() + 19800000 + add * 86400000).toISOString().slice(0, 10);
const place = async (u: string) => { const c = card(), r = await O.saveOrder(t.db, u, c, true); expect(r.ok).toBe(true); return c.id; };
const entries = async (id: string) => (await t.db.query("select type, amount_paise, method from wallet_entries where order_id=$1 order by id", [id])).map((e) => [e.type, e.amount_paise, e.method]);
const get = async (id: string) => (await O.getOrder(t.db, id))!;
const quoted = async (u: string, price = "5000") => {
  const b = board();
  expect((await O.saveOrder(t.db, u, b, true)).ok).toBe(true);
  expect(await Qt.sendQuote(t.db, owner, { orderId: b.id, price, note: "Includes fitting", validUntil: today(3) })).toEqual({ ok: true });
  return { id: b.id, quote: (await Qt.latestQuote(t.db, b.id))!.id };
};

test("an order is placed without money, and is recorded as paid once", async () => {
  const u = await t.user(), id = await place(u);
  expect(await get(id)).toMatchObject({ status: "received", payment_status: "unpaid", price_paise: 60000 });
  expect(await entries(id)).toEqual([]); expect(await orderInvoices(t.db, id)).toEqual([]);
  expect((await X.advance(t.db, owner, id, "in_progress")).ok).toBe(false);
  expect((await P.markPaid(t.db, owner, id, 59900, "")).ok).toBe(false); // not the amount on the order
  const r = await Promise.all([1, 2, 3, 4].map(() => P.markPaid(t.db, owner, id, 60000, "UTR 123")));
  expect(r.every((x) => x.ok)).toBe(true);
  expect(await entries(id)).toEqual([["charge", -60000, "upi"]]);
  expect(await orderInvoices(t.db, id)).toHaveLength(1);
  expect((await get(id)).payment_status).toBe("paid");
  expect((await X.advance(t.db, owner, id, "in_progress")).ok).toBe(true);
  expect((await t.db.query("select wallet_paise from users where id=$1", [u]))[0].wallet_paise).toBe(0);
});
test("saying “I have paid” alerts the owner and payment staff once, and never counts as payment", async () => {
  const u = await t.user({ name: "Rafiq" }), id = await place(u), n = (await get(id)).number;
  const who = async (name: string, mobile: string, permissions: string[]) => { const r = await addStaff(t.db, owner, { name, email: `${name.toLowerCase()}@example.com`, mobile, permissions }); if (!r.ok) throw new Error(); return r.userId; };
  const cashier = await who("Cashier", "9000000701", ["orders", "wallet"]), helper = await who("Helper", "9000000702", ["support"]);
  const checks = async (x: string) => (await N.listNotices(t.db, x)).rows.filter((r) => r.title === `Check payment: KE-${n}`);
  expect((await P.claimPaid(t.db, await t.user(), id)).ok).toBe(false);
  const told = (await Promise.all([P.claimPaid(t.db, u, id), P.claimPaid(t.db, u, id)])).map((r) => r.ok && r.claim).filter(Boolean);
  expect(told).toEqual([expect.objectContaining({ orderId: id, delivery: false, paise: 60000, name: "Rafiq" })]); // one email, even for a double tap
  expect((await checks(owner)).map((r) => r.body)).toEqual(["Rafiq says they paid ₹600. Check your UPI app."]);
  expect([(await checks(cashier)).length, (await checks(helper)).length]).toEqual([1, 0]);
  expect((await get(id)).payment_status).toBe("unpaid");
  expect(await P.moneyToDo(t.db, u)).toMatchObject({ checks: 1, duePaise: 0 });
  // While it is being checked the customer cannot cancel, or the money could be forgotten.
  expect((await Qt.cancelOrder(t.db, { by: "customer", userId: u }, { orderId: id, reason: "" })).ok).toBe(false);
  await P.notReceived(t.db, owner, id);
  expect((await X.orderExtras(t.db, id, false)).messages.at(-1)!.body).toContain("could not find your payment of ₹600");
  expect((await get(id)).paid_claim_at).toBeNull();
  expect(await P.moneyToDo(t.db, u)).toMatchObject({ checks: 0, duePaise: 60000 });
  expect((await O.waitingForCustomer(t.db, u)).map((o) => o.id)).toEqual([id]);
  expect((await O.listOrders(t.db, { status: "unpaid" })).rows.map((o) => o.id)).toContain(id);
});
test("submitting many times at once makes one order", async () => {
  const u = await t.user(), c = card();
  expect((await Promise.all(Array.from({ length: 4 }, () => O.saveOrder(t.db, u, c, true)))).every((x) => x.ok)).toBe(true);
  expect((await O.listOrders(t.db, { userId: u })).total).toBe(1);
});
test("an accepted quote is paid like any other order; the price is the quoted one", async () => {
  const u = await t.user(), q = await quoted(u);
  expect((await P.markPaid(t.db, owner, q.id, 500000, "")).ok).toBe(false); // not accepted yet
  expect((await Qt.answerQuote(t.db, await t.user(), q.id, q.quote, true)).ok).toBe(false);
  await Promise.all([Qt.answerQuote(t.db, u, q.id, q.quote, true), Qt.answerQuote(t.db, u, q.id, q.quote, true)]);
  expect(await get(q.id)).toMatchObject({ status: "received", price_paise: 500000, payment_status: "unpaid" });
  expect((await P.markPaid(t.db, owner, q.id, 500000, "")).ok).toBe(true);
  expect(await entries(q.id)).toEqual([["charge", -500000, "upi"]]);
  expect((await Qt.sendQuote(t.db, owner, { orderId: q.id, price: "1", note: "", validUntil: today(1) })).ok).toBe(false);
});
test("replaced and expired quotes cannot be accepted; declining lets the shop quote again", async () => {
  const u = await t.user(), q = await quoted(u);
  await Qt.sendQuote(t.db, owner, { orderId: q.id, price: "900", note: "", validUntil: today() });
  expect((await Qt.answerQuote(t.db, u, q.id, q.quote, true)).ok).toBe(false);
  const now = (await Qt.latestQuote(t.db, q.id))!;
  await t.db.query("update quotes set expires_at=now() - interval '1 second' where id=$1", [now.id]);
  expect((await Qt.answerQuote(t.db, u, q.id, now.id, true)).ok).toBe(false);
  expect((await get(q.id)).status).toBe("quote_requested");
  const s = (o: object) => Qt.sendQuote(t.db, owner, { orderId: q.id, price: "100", note: "", validUntil: today(1), ...o });
  for (const o of [{ price: "0" }, { price: "x" }, { validUntil: today(-1) }, { validUntil: today(200) }, { validUntil: "" }]) expect((await s(o)).ok).toBe(false);
  expect((await s({})).ok).toBe(true);
  expect((await Qt.answerQuote(t.db, u, q.id, (await Qt.latestQuote(t.db, q.id))!.id, false)).ok).toBe(true);
  expect((await get(q.id)).status).toBe("quote_requested");
});
test("cancelling a paid order asks for a refund, which counts only when it has been sent, once", async () => {
  const u = await t.user(), id = await place(u), me = { by: "customer" as const, userId: u }; await t.pay(id, owner);
  expect((await Qt.cancelOrder(t.db, { by: "customer", userId: await t.user() }, { orderId: id, reason: "" })).ok).toBe(false);
  expect((await Promise.all([1, 2, 3].map(() => Qt.cancelOrder(t.db, me, { orderId: id, reason: "" })))).filter((x) => x.ok).length).toBe(1);
  expect(await get(id)).toMatchObject({ status: "cancelled", payment_status: "paid", refund_due_paise: 60000, refunded_paise: 0, cancelled_by: "customer" });
  expect((await O.listOrders(t.db, { status: "refund" })).rows.map((o) => o.id)).toEqual([id]);
  expect((await N.listNotices(t.db, owner)).rows[0].title).toMatch(/^(Cancelled|Refund to send): KE-/);
  expect((await O.deleteCancelled(t.db, owner, id)).ok).toBe(false); // the customer is still owed money
  expect((await P.markRefunded(t.db, owner, id, 50000, "")).ok).toBe(false);
  await Promise.all([1, 2].map(() => P.markRefunded(t.db, owner, id, 60000, "UTR 9")));
  expect(await entries(id)).toEqual([["charge", -60000, "upi"], ["refund", 60000, "upi"]]);
  expect(await get(id)).toMatchObject({ payment_status: "refunded", refund_due_paise: 0, refunded_paise: 60000 });
  expect((await O.deleteCancelled(t.db, owner, id)).ok).toBe(true);
});
test("once work starts only the shop cancels, never returning more than was paid", async () => {
  const u = await t.user(), id = await place(u), shop = { by: "shop" as const, userId: owner }; await t.pay(id, owner);
  await X.advance(t.db, owner, id, "in_progress");
  expect((await Qt.cancelOrder(t.db, { by: "customer", userId: u }, { orderId: id, reason: "" })).ok).toBe(false);
  for (const refund of ["600.01", "", "-5"]) expect(await Qt.cancelOrder(t.db, shop, { orderId: id, reason: "Out of stock", refund })).toMatchObject({ ok: false, errors: { refund: expect.anything() } });
  expect((await Qt.cancelOrder(t.db, shop, { orderId: id, reason: "", refund: "100" })).ok).toBe(false);
  expect(await Qt.cancelOrder(t.db, shop, { orderId: id, reason: "Out of stock", refund: "250" })).toEqual({ ok: true, refunded: 25000 });
  expect((await P.markRefunded(t.db, owner, id, 25000, "")).ok).toBe(true);
  expect(await get(id)).toMatchObject({ payment_status: "partly_refunded", refunded_paise: 25000 });
});
test("an unpaid order is cancelled with nothing to return", async () => {
  const u = await t.user(), id = await place(u);
  expect(await Qt.cancelOrder(t.db, { by: "customer", userId: u }, { orderId: id, reason: "" })).toEqual({ ok: true, refunded: 0 });
  expect(await get(id)).toMatchObject({ refund_due_paise: 0, payment_status: "unpaid" });
  expect((await P.markPaid(t.db, owner, id, 60000, "")).ok).toBe(false);
  expect(await entries(id)).toEqual([]);
});
test("payment records cannot be edited or deleted, even directly in the database", async () => {
  await expect(t.db.query("update wallet_entries set amount_paise=1")).rejects.toThrow("cannot be changed");
  await expect(t.db.query("delete from wallet_entries")).rejects.toThrow("cannot be changed");
});
test("the payment list uses Indian days, hides old wallet top-ups, and its CSV is safe to open", async () => {
  const u = await t.user(), id = await place(u);
  await t.db.query("insert into wallet_entries(user_id,type,amount_paise,balance_after,reason,created_by) values ($1,'manual_credit',100,100,'old',$2)", [u, owner]);
  expect((await P.markPaid(t.db, owner, id, 60000, '=HYPERLINK("x")')).ok).toBe(true);
  const f = (o: object) => P.ledger(t.db, { userId: u, ...o }).then((r) => r.total);
  expect([await f({}), await f({ type: "refund" }), await f({ from: today(), to: today() }), await f({ to: today(-1) }), await f({ from: "junk", type: "junk" })]).toEqual([1, 0, 1, 0, 1]);
  const csv = await P.ledgerCsv(t.db, { userId: u });
  expect(csv).toContain(`"'=HYPERLINK(""x"")",600.00,"Owner Name"`);
  expect(csv.trim().split("\r\n").length).toBe(2);
});
