import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import { activity } from "../src/lib/core/events.ts";
import * as O from "../src/lib/core/orders.ts";
import { confirmEmail, dropUnconfirmed, login, startEmailCheck } from "../src/lib/core/auth.ts";
import { shareOut } from "../src/lib/core/share.ts";
import { addStaff, updateStaff, workers } from "../src/lib/core/staff.ts";
import * as X from "../src/lib/core/workflow.ts";
import { setup } from "./helpers.ts";
let t: Awaited<ReturnType<typeof setup>>, owner: string, cust: string, n = 0;
beforeAll(async () => { t = await setup(); owner = await t.user({ name: "Owner Name" }, "owner"); cust = await t.user(); });
const card = () => ({ id: randomUUID(), serviceId: t.svc("Plastic cards").id, notes: "", fileIds: [] as string[], input: { quantity: 10, width: null, height: null, options: { sides: "One side" } }, expectedPaise: 60000 });
const place = async (submit = true) => { const c = card(), r = await O.saveOrder(t.db, cust, c, submit); if (!r.ok) throw new Error(JSON.stringify(r)); return c.id; };
const hire = async (name: string, permissions = ["orders"]) => { n++; const r = await addStaff(t.db, owner, { name, email: `st${n}@example.com`, mobile: `900000010${n}`, permissions }); if (!r.ok) throw new Error(JSON.stringify(r)); return (await t.db.query("select id from users where email=$1", [`st${n}@example.com`]))[0].id as string; };
const who = async (id: string) => (await t.db.query("select assigned_to from orders where id=$1", [id]))[0].assigned_to as string | null;
const load = async () => Object.fromEntries((await workers(t.db)).map((w) => [w.name, w.open]));

test("orders are shared equally, handed over, and passed on when someone leaves", async () => {
  const first = await place();
  expect(await who(first)).toBeNull(); // no staff yet
  const a = await hire("Asif");
  expect(await who(first)).toBe(a); // waiting work goes to the first person who can do it
  const b = await hire("Bilal"); await hire("Support Only", ["support"]);
  const draft = await place(false);
  expect(await who(draft)).toBeNull();
  await Promise.all([place(), place(), place()]);
  expect(await load()).toEqual({ Asif: 2, Bilal: 2, "Owner Name": 0 });

  // Bilal hands one to Asif, so the next two come back to Bilal.
  const [his] = (await O.listOrders(t.db, { worker: b, status: "open" })).rows;
  expect(his.worker).toBe("Bilal");
  expect((await X.setPlan(t.db, b, his.id, a, "")).ok).toBe(true);
  expect((await activity(t.db)).rows.find((r) => r.action === "Handed over order")).toMatchObject({ name: "Bilal", detail: "From: Bilal. To: Asif" });
  expect(await load()).toMatchObject({ Asif: 3, Bilal: 1 });
  expect([await who(await place()), await who(await place())]).toEqual([b, b]);

  // Each person's first look is kept, for staff only.
  expect([await X.markOpened(t.db, b, first), await X.markOpened(t.db, a, first), await X.markOpened(t.db, a, first)]).toEqual([true, true, false]);

  // Finished work no longer counts.
  await t.pay(first, a);
  for (const to of ["in_progress", "ready", "completed"]) await X.advance(t.db, a, first, to);
  const history = async (shop: boolean) => (await X.orderExtras(t.db, first, shop)).events;
  expect((await history(true)).filter((e) => e.status === "opened").map((e) => e.name)).toEqual(["Bilal", "Asif"]);
  expect((await history(true)).at(-1)).toMatchObject({ status: "completed", name: "Asif" });
  expect((await history(false)).some((e) => e.status === "opened" || e.name || e.created_by)).toBe(false);
  expect(await X.markOpened(t.db, owner, first)).toBe(false); // finished
  expect(await X.markOpened(t.db, owner, draft)).toBe(false);
  expect(await load()).toMatchObject({ Asif: 2, Bilal: 3 });
  expect(await who(await place())).toBe(a);

  const support = (await t.db.query("select id from users where name='Support Only'"))[0].id;
  expect((await X.setPlan(t.db, a, his.id, support, "")).ok).toBe(false);

  await updateStaff(t.db, owner, a, { blocked: true });
  expect(await load()).toEqual({ Bilal: 6, "Owner Name": 0 });
  expect(await who(first)).toBe(a); // history stays
  await updateStaff(t.db, owner, b, { permissions: [] });
  expect((await O.listOrders(t.db, { status: "open" })).rows.every((o) => o.worker === null)).toBe(true);
  await updateStaff(t.db, owner, a, { blocked: false });
  expect(await load()).toMatchObject({ Asif: 6 });
});
test("new staff cannot sign in or get orders until they confirm their email; never confirmed means removed after a week", async () => {
  const add = async (name: string, mobile: string) => { const r = await addStaff(t.db, owner, { name, email: `${name.toLowerCase()}@example.com`, mobile, permissions: ["orders"] }, false); if (!r.ok) throw new Error(JSON.stringify(r)); return r; };
  const z = await add("Zubair", "9000000191"), lost = await add("Lost", "9000000192");
  const id = await place();
  expect([z.userId, lost.userId]).not.toContain(await who(id));
  expect((await load()).Zubair).toBeUndefined();
  expect((await X.setPlan(t.db, owner, id, z.userId, "")).ok).toBe(false);
  expect(await login(t.db, "zubair@example.com", z.password, "7")).toMatchObject({ ok: false, confirm: z.userId });
  expect(await confirmEmail(t.db, (await startEmailCheck(t.db, z.userId))!.token)).toEqual({ id: z.userId, role: "staff" });
  await t.db.tx(shareOut);
  expect((await login(t.db, "zubair@example.com", z.password, "7")).ok).toBe(true);
  expect((await X.setPlan(t.db, owner, id, z.userId, "")).ok).toBe(true);
  const left = async () => (await t.db.query("select id from users where id = any($1::uuid[])", [[z.userId, lost.userId]])).map((x) => x.id);
  await t.db.query("update users set created_at = now() - interval '2 days' where id=$1", [lost.userId]);
  await dropUnconfirmed(t.db);
  expect(await left()).toHaveLength(2);
  await t.db.query("update users set created_at = now() - interval '8 days' where id = any($1::uuid[])", [[z.userId, lost.userId]]);
  await dropUnconfirmed(t.db);
  expect(await left()).toEqual([z.userId]);
});
