import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import * as O from "../src/lib/core/orders.ts";
import * as X from "../src/lib/core/workflow.ts";
import * as Qt from "../src/lib/core/quotes.ts";
import * as F from "../src/lib/core/files.ts";
import * as A from "../src/lib/core/auth.ts";
import * as S from "../src/lib/core/staff.ts";
import { claimPaid, ledger, markPaid, markRefunded } from "../src/lib/core/payments.ts";
import { readableFile } from "../src/lib/core/attach.ts";
import { activity } from "../src/lib/core/events.ts";
import { purgeFiles } from "../src/lib/core/daily.ts";
import { report } from "../src/lib/core/reports.ts";
import { saveService } from "../src/lib/core/services.ts";
import type { User } from "../src/lib/core/types.ts";
import { setup } from "./helpers.ts";
let t: Awaited<ReturnType<typeof setup>>, owner: string;
beforeAll(async () => { t = await setup(); owner = await t.user({ name: "Owner Name" }, "owner"); });
const card = () => ({ id: randomUUID(), serviceId: t.svc("Plastic cards").id, notes: "", fileIds: [] as string[], input: { quantity: 10, width: null, height: null, options: { sides: "One side" } }, expectedPaise: 60000 });
const place = async (u: string) => { const c = card(); const r = await O.saveOrder(t.db, u, c, true); if (!r.ok) throw new Error(JSON.stringify(r)); await t.pay(c.id, owner); return c.id; };
const file = async (u: string) => { const b = await F.beginUpload(t.db, u, { name: "a.pdf", size: 6, type: "application/pdf" }); if (!b.ok) throw new Error(); await F.finishUpload(t.db, b.file, Buffer.from("%PDF-1"), 6); return b.file.id; };
const as = async (id: string) => (await t.db.query<User>("select * from users where id=$1", [id]))[0];
const st = async (id: string) => (await O.getOrder(t.db, id))!.status;

test("P3-01 and P3-02 only allowed status moves work, each shows on the timeline", async () => {
  const u = await t.user(), id = await place(u);
  for (const to of ["ready", "completed", "design_approval", "cancelled", "draft", ""]) expect((await X.advance(t.db, owner, id, to)).ok).toBe(false);
  for (const to of ["in_progress", "ready", "ready", "completed"]) expect((await X.advance(t.db, owner, id, to)).ok).toBe(true);
  expect((await X.advance(t.db, owner, id, "ready")).ok).toBe(false);
  expect((await X.orderExtras(t.db, id, false)).events.map((e) => e.status)).toEqual(["received", "received", "in_progress", "ready", "completed"]); // placed, then paid
  expect((await Qt.cancelOrder(t.db, { by: "shop", userId: owner }, { orderId: id, reason: "too late", refund: "0" })).ok).toBe(false);
});
test("unpaid orders cannot start", async () => {
  const u = await t.user(), c = card();
  await O.saveOrder(t.db, u, c, false);
  await t.db.query("update orders set status='received' where id=$1", [c.id]);
  expect((await X.advance(t.db, owner, c.id, "in_progress")).ok).toBe(false);
  expect((await X.sendDesign(t.db, owner, c.id, [await file(owner)], "")).ok).toBe(false);
});
test("P3-03 and P3-04 design versions, changes, approval, and the approved one is final", async () => {
  const u = await t.user(), id = await place(u), other = await t.user();
  const designs = async () => (await X.orderExtras(t.db, id, false)).designs;
  expect((await X.sendDesign(t.db, owner, id, [await file(u)], "")).ok).toBe(false); // someone else's file
  expect((await X.sendDesign(t.db, owner, id, [await file(owner)], "First")).ok).toBe(true);
  const v1 = (await designs())[0].id;
  expect((await X.advance(t.db, owner, id, "in_progress")).ok).toBe(false); // only the customer can approve
  expect((await X.answerDesign(t.db, other, id, v1, true, "")).ok).toBe(false);
  expect((await X.answerDesign(t.db, u, id, v1, false, "")).ok).toBe(false);
  expect((await X.answerDesign(t.db, u, id, v1, false, "Bigger logo")).ok).toBe(true);
  await X.sendDesign(t.db, owner, id, [await file(owner)], ""); await X.sendDesign(t.db, owner, id, [await file(owner)], "");
  const [v3, v2] = await designs();
  expect((await X.answerDesign(t.db, u, id, v2.id, true, "")).ok).toBe(false);
  expect((await X.answerDesign(t.db, u, id, v3.id, true, "")).ok).toBe(true);
  expect((await designs()).map((d) => [d.version, d.status])).toEqual([[3, "approved"], [2, "replaced"], [1, "changes"]]);
  expect(await st(id)).toBe("in_progress");
  expect((await X.sendDesign(t.db, owner, id, [await file(owner)], "")).ok).toBe(false);
});
test("P3-05 and P3-06 internal notes and files stay hidden from customers and strangers", async () => {
  const u = await as(await t.user()), stranger = await as(await t.user()), id = await place(u.id), boss = await as(owner);
  const [note, open, result] = [await file(owner), await file(owner), await file(owner)];
  await X.messageOrder(t.db, boss, id, "Supplier is late", true, [note]);
  await X.messageOrder(t.db, boss, id, "We have started", false, [open]);
  expect((await X.addResults(t.db, owner, id, [result])).ok).toBe(true);
  expect((await X.messageOrder(t.db, u, id, "Pretend note", true, [])).ok).toBe(true);
  expect((await X.messageOrder(t.db, stranger, id, "hello", false, [])).ok).toBe(false);
  expect((await X.orderExtras(t.db, id, false)).messages.map((m) => m.body)).toEqual(["We have started", "Pretend note"]);
  expect((await X.orderExtras(t.db, id, true)).messages.length).toBe(3);
  const see = async (who: User) => Promise.all([note, open, result].map(async (f) => !!(await readableFile(t.db, who, f))));
  expect(await see(u)).toEqual([false, true, true]);
  expect(await see(stranger)).toEqual([false, false, false]);
  expect(await see(boss)).toEqual([true, true, true]);
});
test("P3-07 delivery must be priced and paid before completing; cancelling refunds it too", async () => {
  const u = await t.user(), id = await place(u);
  expect((await X.chooseDelivery(t.db, u, id, "delivery", "short")).ok).toBe(false);
  expect((await X.chooseDelivery(t.db, u, id, "delivery", "House 4, Rajbagh, Srinagar 190008")).ok).toBe(true);
  await X.advance(t.db, owner, id, "in_progress"); await X.advance(t.db, owner, id, "ready");
  expect((await X.advance(t.db, owner, id, "completed")).ok).toBe(false);
  await X.priceDelivery(t.db, owner, id, "150");
  await X.priceDelivery(t.db, owner, id, "80");
  expect((await markPaid(t.db, owner, id, 15000, "")).ok).toBe(false); // price changed since it was shown
  await claimPaid(t.db, u, id);
  expect((await X.priceDelivery(t.db, owner, id, "90")).ok).toBe(false); // they have already paid 80
  expect((await X.chooseDelivery(t.db, u, id, "collection", "")).ok).toBe(false);
  await Promise.all([markPaid(t.db, owner, id, 8000, ""), markPaid(t.db, owner, id, 8000, "")]);
  expect((await ledger(t.db, { userId: u })).rows.map((e) => e.amount_paise)).toEqual([8000, 60000]);
  expect((await X.chooseDelivery(t.db, u, id, "collection", "")).ok).toBe(false);
  expect(await Qt.cancelOrder(t.db, { by: "shop", userId: owner }, { orderId: id, reason: "Damaged", refund: "680" })).toEqual({ ok: true, refunded: 68000 });
  expect((await markRefunded(t.db, owner, id, 68000, "")).ok).toBe(true);
  expect(await O.getOrder(t.db, id)).toMatchObject({ payment_status: "refunded" });
});
test("P3-09 ticket status follows the conversation and tickets are private", async () => {
  const u = await as(await t.user()), stranger = await as(await t.user()), boss = await as(owner);
  const r = await X.openTicket(t.db, u, "Wrong colour", "The banner is red", [await file(u.id)]);
  if (!r.ok) throw new Error();
  const s = async () => (await X.getTicket(t.db, r.id, u.id))!.status;
  await X.replyTicket(t.db, boss, r.id, "check with printer", true, []); expect(await s()).toBe("open");
  await X.replyTicket(t.db, boss, r.id, "We will reprint", false, []); expect(await s()).toBe("answered");
  expect((await X.getTicket(t.db, r.id, u.id))!.messages.map((m) => m.body)).toEqual(["The banner is red", "We will reprint"]);
  await X.replyTicket(t.db, u, r.id, "Thanks", false, []); expect(await s()).toBe("open");
  await X.closeTicket(t.db, stranger, r.id); expect(await s()).toBe("open");
  await X.closeTicket(t.db, u, r.id); expect(await s()).toBe("closed");
  expect(await X.getTicket(t.db, r.id, stranger.id)).toBeNull();
  expect((await X.replyTicket(t.db, stranger, r.id, "hi", false, [])).ok).toBe(false);
});
test("new staff set their own password from the emailed link, which also confirms their email", async () => {
  const r = await S.addStaff(t.db, owner, { name: "Nadia", email: "nadia@example.com", mobile: "9111111122", permissions: ["support"] }, false); if (!r.ok) throw new Error();
  const signIn = async (p: string) => (await A.login(t.db, "nadia@example.com", p, "77")).ok, confirmed = async () => (await S.listStaff(t.db)).find((s) => s.id === r.userId)!.confirmed;
  const old = (await A.startInvite(t.db, r.userId))!, now = (await A.startInvite(t.db, r.userId))!;
  expect(now.email).toBe("nadia@example.com");
  expect((await A.resetPassword(t.db, old.token, "Chinar-tree7")).ok).toBe(false); // replaced by the newer link
  expect((await A.resetPassword(t.db, now.token, "weak")).ok).toBe(false);
  expect([await confirmed(), await signIn("Chinar-tree7")]).toEqual([false, false]);
  expect((await A.resetPassword(t.db, now.token, "Chinar-tree7")).ok).toBe(true);
  expect([await confirmed(), await signIn("Chinar-tree7")]).toEqual([true, true]);
  expect((await A.resetPassword(t.db, now.token, "Walnut-wood8!")).ok).toBe(false); // works once
  const late = (await A.startInvite(t.db, r.userId))!;
  expect(await signIn("Chinar-tree7")).toBe(true); // asking for a link changes nothing yet
  await t.db.query("update password_resets set expires_at=now() - interval '1 second' where user_id=$1", [r.userId]);
  expect((await A.resetPassword(t.db, late.token, "Walnut-wood8!")).ok).toBe(false);
  await S.updateStaff(t.db, owner, r.userId, { blocked: true });
  for (const id of [r.userId, owner, await t.user()]) expect(await A.startInvite(t.db, id)).toBeNull(); // blocked, owner, customer
});
test("P3-10 staff get only what they were given, and only the owner role is all-powerful", async () => {
  const r = await S.addStaff(t.db, owner, { name: "Staff One", email: "staff@example.com", mobile: "9111111111", permissions: ["orders", "nonsense"] });
  if (!r.ok) throw new Error();
  const l = await A.login(t.db, "staff@example.com", r.password, "9");
  if (!l.ok) throw new Error();
  const token = await A.createSession(t.db, l.userId);
  const me = (await A.sessionUser(t.db, token))!;
  expect(me.permissions).toEqual(["orders"]);
  expect([S.can(me, "orders"), S.can(me, "refunds"), S.can(me, "wallet")]).toEqual([true, false, false]);
  expect(S.can({ role: "customer", permissions: ["wallet"] }, "wallet")).toBe(false);
  await S.updateStaff(t.db, owner, me.id, { permissions: ["support"] });
  const now = (await A.sessionUser(t.db, token))!;
  const id = await place(await t.user()), f = await file(owner);
  await X.addResults(t.db, owner, id, [f]);
  expect(await readableFile(t.db, now, f)).toBeNull();
  await S.updateStaff(t.db, owner, me.id, { blocked: true });
  expect(await A.sessionUser(t.db, token)).toBeNull();
  expect((await S.updateStaff(t.db, owner, owner, { blocked: true })).ok).toBe(false);
});
test("P3-11 report totals match the ledger", async () => {
  const day = new Date(Date.now() + 19800000).toISOString().slice(0, 10), r = (await report(t.db, day, day))!;
  const [l] = await t.db.query("select sum(amount_paise)::text n from wallet_entries");
  expect(r.refunds - r.sales).toBe(Number(l.n));
  expect(r.services.reduce((n, s) => n + s.paise, 0)).toBe(r.net);
  expect(r.sales).toBeGreaterThan(0);
  expect((await report(t.db, "2020-01-01", "2020-01-02"))).toMatchObject({ sales: 0, services: [], orders: { placed: 0 } });
  expect(await report(t.db, "x", day)).toBeNull();
});
test("P3-12 price changes are logged with old and new, and the log is permanent", async () => {
  const s = t.svc("Letterheads");
  await saveService(t.db, s.id, { ...s, pricing: { ...s.pricing, basePaise: 50000 } }, owner);
  expect((await activity(t.db)).rows[0]).toMatchObject({ action: "Changed service", record: "Letterheads", name: "Owner Name", detail: expect.stringMatching(/₹350.*→.*₹500/) });
  await expect(t.db.query("delete from activity_log")).rejects.toThrow("cannot be changed");
});
test("old files are deleted on time: identity papers first, live orders never", async () => {
  const u = await t.user(), live = card(), done = card(), f = [await file(u), await file(u), await file(u)], stray = await file(u);
  await O.saveOrder(t.db, u, { ...live, fileIds: [f[0]] }, true); await O.saveOrder(t.db, u, { ...done, fileIds: [f[1], f[2]] }, true); await t.pay(done.id, owner);
  await t.db.query("update files set doc_key='identity' where id=$1", [f[2]]);
  for (const s of ["in_progress", "ready", "completed"]) await X.advance(t.db, owner, done.id, s);
  const [d] = await t.db.query("select round(extract(epoch from delete_after-now())/86400)::int a, (select round(extract(epoch from delete_after-now())/86400)::int from files where id=$2) b from files where id=$1", [f[1], f[2]]);
  expect(d).toEqual({ a: 90, b: 30 });
  await t.db.query("update files set delete_after=now()-interval '1 day' where id=$1", [f[2]]);
  await t.db.query("update files set created_at=now()-interval '3 days' where user_id=$1", [u]);
  const removed: string[] = [];
  await purgeFiles(t.db, async (p) => { removed.push(p.split("/")[1].split(".")[0]); });
  expect(removed.sort()).toEqual([f[2], stray].sort());
  expect(await readableFile(t.db, await as(u), f[2])).toBeNull();
});
test("a customer can send five messages a day across orders and support; the shop has no limit", async () => {
  const id = await t.user(), [u] = await t.db.query<any>("select * from users where id=$1", [id]);
  const [boss] = await t.db.query<any>("select * from users where role='owner' limit 1");
  const first = await X.openTicket(t.db, u, "Question", "one", []); if (!first.ok) throw new Error("ticket");
  for (const text of ["two", "three", "four", "five"]) expect((await X.replyTicket(t.db, u, first.id, text, false, [])).ok).toBe(true);
  expect(await X.replyTicket(t.db, u, first.id, "six", false, [])).toMatchObject({ ok: false, errors: { form: expect.stringContaining("5 messages a day") } });
  expect((await X.openTicket(t.db, u, "Another", "seven", [])).ok).toBe(false);
  for (let i = 0; i < 7; i++) expect((await X.replyTicket(t.db, boss, first.id, "reply " + i, false, [])).ok).toBe(true);
  await t.db.query("update messages set created_at = now() - interval '25 hours' where user_id=$1", [id]);
  expect((await X.replyTicket(t.db, u, first.id, "next day", false, [])).ok).toBe(true);
});
test("only cancelled orders can be deleted; money records stay and everything else goes", async () => {
  const u = await t.user(), id = await place(u), f = await file(u);
  expect((await X.messageOrder(t.db, await as(u), id, "see file", false, [f])).ok).toBe(true);
  await X.sendDesign(t.db, owner, id, [await file(owner)], "");
  expect((await O.deleteCancelled(t.db, owner, id)).ok).toBe(false);
  await Qt.cancelOrder(t.db, { by: "shop", userId: owner }, { orderId: id, reason: "Not needed" });
  await markRefunded(t.db, owner, id, 60000, "");
  const listed = async () => (await O.listOrders(t.db, { userId: u })).rows.map((o) => o.id);
  expect(await listed()).toEqual([id]);
  await Promise.all([O.deleteCancelled(t.db, owner, id), O.deleteCancelled(t.db, owner, id)]);
  expect(await listed()).toEqual([]);
  expect((await O.listOrders(t.db, { status: "cancelled" })).rows.map((o) => o.id)).not.toContain(id);
  expect((await O.countByStatus(t.db, u)).cancelled).toBeUndefined();
  expect(await O.getOrder(t.db, id, u)).toBeNull();
  expect((await X.messageOrder(t.db, await as(u), id, "hello", false, [])).ok).toBe(false);
  for (const x of ["messages", "designs", "order_events", "files"]) expect(await t.db.query(`select 1 from ${x} where order_id=$1`, [id])).toHaveLength(0);
  expect(await t.db.query("select 1 from invoices where order_id=$1", [id])).toHaveLength(1);
  expect((await ledger(t.db, { userId: u })).rows.filter((e) => e.order_id === id).map((e) => [e.type, e.amount_paise])).toEqual([["refund", -60000], ["charge", 60000]]);
  const removed: string[] = [];
  await purgeFiles(t.db, async (p) => { removed.push(p); });
  expect(removed.some((p) => p.includes(f))).toBe(true);
  expect(await t.db.query("select 1 from files where id=$1", [f])).toHaveLength(0);
  expect((await activity(t.db)).rows.filter((r) => r.action === "Deleted order")).toHaveLength(1);
});
test("a cancelled order that was never paid is removed completely", async () => {
  const u = await t.user(), c = card();
  await O.saveOrder(t.db, u, c, false);
  await t.db.query("update orders set status='quote_requested', submitted_at=now() where id=$1", [c.id]);
  await Qt.cancelOrder(t.db, { by: "customer", userId: u }, { orderId: c.id, reason: "" });
  expect((await O.deleteCancelled(t.db, owner, c.id)).ok).toBe(true);
  expect(await t.db.query("select 1 from orders where id=$1", [c.id])).toHaveLength(0);
});
test("files in a draft go after 30 untouched days; the draft stays", async () => {
  const u = await t.user(), old = { ...card(), fileIds: [await file(u)] }, fresh = { ...card(), fileIds: [await file(u)] };
  for (const c of [old, fresh]) expect((await O.saveOrder(t.db, u, c, false)).ok).toBe(true);
  await t.db.query("update orders set updated_at = now() - interval '31 days' where id=$1", [old.id]);
  await purgeFiles(t.db, async () => {});
  expect((await O.getOrder(t.db, old.id, u))!.files).toHaveLength(0);
  expect((await O.getOrder(t.db, fresh.id, u))!.files).toHaveLength(1);
});
