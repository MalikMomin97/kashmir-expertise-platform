import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import * as A from "../src/lib/core/auth.ts";
import * as N from "../src/lib/core/notices.ts";
import * as O from "../src/lib/core/orders.ts";
import { cancelOrder } from "../src/lib/core/quotes.ts";
import { addStaff, updateStaff } from "../src/lib/core/staff.ts";
import type { User } from "../src/lib/core/types.ts";
import * as X from "../src/lib/core/workflow.ts";
import { setup } from "./helpers.ts";
let t: Awaited<ReturnType<typeof setup>>, owner: string, cust: string, a: string, b: string;
const card = () => ({ id: randomUUID(), serviceId: t.svc("Plastic cards").id, notes: "", fileIds: [] as string[], input: { quantity: 10, width: null, height: null, options: { sides: "One side" } }, expectedPaise: 60000 });
const place = async (c = card()) => { const r = await O.saveOrder(t.db, cust, c, true); if (!r.ok) throw new Error(JSON.stringify(r)); return c; };
const hire = async (name: string, mobile: string) => { const r = await addStaff(t.db, owner, { name, email: `${name}@example.com`, mobile, permissions: ["orders"] }); if (!r.ok) throw new Error(JSON.stringify(r)); return (await t.db.query("select id from users where email=$1", [`${name.toLowerCase()}@example.com`]))[0].id as string; };
const titles = async (id: string) => (await N.listNotices(t.db, id)).rows.map((n) => n.title);
const as = async (id: string) => (await t.db.query<User>("select * from users where id=$1", [id]))[0];
const device = (n: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } });
beforeAll(async () => { t = await setup(); owner = await t.user({ name: "Owner Name" }, "owner"); cust = await t.user({ name: "Cust" }); a = await hire("Asif", "9000000401"); b = await hire("Bilal", "9000000402"); });

test("the owner hears of every order, staff only of their own", async () => {
  const c = card();
  await place(c); await place(c); // a double click is one order
  expect(await titles(owner)).toEqual(["New order KE-1001"]);
  expect((await N.listNotices(t.db, owner)).rows[0]).toMatchObject({ body: "Plastic cards, ₹600, not paid yet. Given to Asif.", link: `/admin/orders/${c.id}` });
  expect(await titles(a)).toEqual(["New order for you: KE-1001"]);
  expect(await titles(b)).toEqual([]);

  await X.setPlan(t.db, a, c.id, b, "");
  await X.setPlan(t.db, a, c.id, b, "2030-01-01"); // same person: no second notice
  expect((await N.listNotices(t.db, b)).rows).toMatchObject([{ title: "KE-1001 was given to you", body: "Plastic cards, from Asif" }]);

  await X.messageOrder(t.db, await as(cust), c.id, "Is it ready?", false, []);
  await X.messageOrder(t.db, await as(a), c.id, "Soon", false, []);
  expect(await cancelOrder(t.db, { by: "customer", userId: cust }, { orderId: c.id, reason: "" })).toMatchObject({ ok: true });
  expect(await titles(b)).toEqual(["Cancelled: KE-1001", "Message about KE-1001", "KE-1001 was given to you"]);
  expect(await titles(cust)).toEqual([]);
  expect(await titles(owner)).toHaveLength(1);
});
test("reading is private to each person", async () => {
  const mine = (await N.listNotices(t.db, b)).rows;
  await N.readNotices(t.db, a, mine[0].id, false);
  expect((await N.listNotices(t.db, b)).unread).toBe(3);
  await N.readNotices(t.db, b, mine[1].id, false);
  expect((await N.listNotices(t.db, b)).unread).toBe(2);
  await N.readNotices(t.db, b, mine[0].id, true);
  expect((await N.listNotices(t.db, b)).unread).toBe(0);
});
test("each alert goes once, only to that person's signed-in computers", async () => {
  await t.db.query("update notices set pushed=true");
  const [so, sb, sc] = [await A.createSession(t.db, owner), await A.createSession(t.db, b), await A.createSession(t.db, a)], sent: string[] = [];
  await N.saveDevice(t.db, owner, so, device("own")); await N.saveDevice(t.db, b, sb, device("bil")); await N.saveDevice(t.db, a, sc, device("asi"));
  await place();
  const push: N.Push = async (d, n) => { sent.push(`${d.endpoint.split("/").pop()}:${n.title}`); return !d.endpoint.endsWith("own"); };
  await Promise.all([N.sendPushes(t.db, push), N.sendPushes(t.db, push)]);
  expect(sent).toHaveLength(2);
  expect(sent.some((s) => s.startsWith("own:New order KE-"))).toBe(true);
  expect(sent.some((s) => /^(asi|bil):New order for you/.test(s))).toBe(true);
  const left = async () => (await t.db.query("select endpoint from push_devices order by 1")).map((r) => r.endpoint.split("/").pop());
  expect(await left()).toEqual(["asi", "bil"]); // the owner's browser said it was gone
  await A.endSession(t.db, sc);
  await updateStaff(t.db, owner, b, { blocked: true });
  expect(await left()).toEqual([]);
});
test("alerts can only be sent to the browser makers' services", () => {
  const ok = (endpoint: string) => N.deviceSchema.safeParse({ ...device("x"), endpoint }).success;
  for (const u of ["https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-pn1p.notify.windows.com/w/?token=x", "https://web.push.apple.com/x"]) expect(ok(u)).toBe(true);
  for (const u of ["http://fcm.googleapis.com/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "https://127.0.0.1/x", "https://evilnotify.windows.com.co/x", "x"]) expect(ok(u)).toBe(false);
});

test("a new ticket and a customer's reply reach the owner and support staff only", async () => {
  const c = await as(cust), sup = await addStaff(t.db, owner, { name: "Sadia", email: "sadia@example.com", mobile: "9000000409", permissions: ["support"] }); if (!sup.ok) throw new Error("staff");
  const s = (await t.db.query("select id from users where email='sadia@example.com'"))[0].id, before = { a: (await titles(a)).length, b: (await titles(b)).length };
  await t.db.query("update messages set created_at = now() - interval '2 days'"); // fresh daily allowance
  const r = await X.openTicket(t.db, c, "Wrong colour", "The banner is red", []); if (!r.ok) throw new Error(JSON.stringify(r));
  const [k] = await t.db.query("select number from tickets where id=$1", [r.id]);
  expect((await N.listNotices(t.db, s)).rows).toMatchObject([{ title: `New support ticket T-${k.number}`, body: "Cust: Wrong colour", link: `/admin/support/${r.id}` }]);
  await X.replyTicket(t.db, await as(s), r.id, "We will check", false, []); // the shop's own words alert nobody
  await X.replyTicket(t.db, c, r.id, "Thank you", false, []);
  expect(await titles(s)).toEqual([`Reply on support ticket T-${k.number}`, `New support ticket T-${k.number}`]);
  expect((await titles(owner)).slice(0, 2)).toEqual(await titles(s));
  expect([(await titles(a)).length, (await titles(b)).length]).toEqual([before.a, before.b]);
  expect(await titles(cust)).toEqual([]);
});
test("the bell shows today only, older ones are deleted, and its mark changes only when something changes", async () => {
  const before = await N.listNotices(t.db, owner), mark = await N.noticeMark(t.db, owner);
  expect(before.rows.length).toBeGreaterThan(1);
  expect(await N.noticeMark(t.db, owner)).toBe(mark);
  await t.db.query("update notices set created_at = now() - interval '25 hours' where id=$1::text::bigint", [before.rows[0].id]);
  const now = await N.listNotices(t.db, owner);
  expect(now.rows.map((n) => n.id)).toEqual(before.rows.slice(1).map((n) => n.id));
  expect(now.unread).toBe(before.unread - 1);
  expect(await N.noticeMark(t.db, owner)).not.toBe(mark);
  await N.clearOldNotices(t.db);
  expect(await t.db.query("select 1 from notices where id=$1::text::bigint", [before.rows[0].id])).toHaveLength(0);
  expect((await N.listNotices(t.db, owner)).rows).toHaveLength(now.rows.length);
  const m2 = await N.noticeMark(t.db, owner);
  await N.readNotices(t.db, owner, now.rows[0].id, false);
  expect(await N.noticeMark(t.db, owner)).not.toBe(m2);
});
