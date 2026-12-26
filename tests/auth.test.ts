import { beforeAll, expect, test } from "vitest";
import * as A from "../src/lib/core/auth.ts";
import { setBlocked } from "../src/lib/core/orders.ts";
import { setup } from "./helpers.ts";
let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { t = await setup(); });
const reg = (o: object) => A.register(t.db, { name: "Aa Bb", mobile: "9000000001", email: "dup@example.com", shop_name: "", password: "longenough", ...o });

test("P1-01 duplicates are refused with the right field, including case and +91 forms", async () => {
  expect((await reg({})).ok).toBe(true);
  expect(await reg({ mobile: "9000000002", email: "DUP@example.com" })).toMatchObject({ ok: false, errors: { email: expect.stringContaining("already exists") } });
  expect(await reg({ mobile: "+91 90000 00001", email: "other@example.com" })).toMatchObject({ ok: false, errors: { mobile: expect.stringContaining("already exists") } });
  expect(await reg({ mobile: "123", email: "bad", password: "x" })).toMatchObject({ ok: false, errors: { mobile: expect.anything(), email: expect.anything(), password: expect.anything() } });
});
test("P1-02 a reset link works once, ends sessions, and expires", async () => {
  const id = await t.user({ email: "reset@example.com" });
  const s = await A.createSession(t.db, id);
  const r = await A.requestReset(t.db, "RESET@example.com", "1");
  expect((await A.resetPassword(t.db, r!.token, "brand new pass")).ok).toBe(true);
  expect((await A.resetPassword(t.db, r!.token, "again new pass")).ok).toBe(false);
  expect(await A.sessionUser(t.db, s)).toBeNull();
  expect((await A.login(t.db, "reset@example.com", "brand new pass", "1")).ok).toBe(true);
  const r2 = await A.requestReset(t.db, "reset@example.com", "1");
  await t.db.query("update password_resets set expires_at=now() - interval '1 minute'");
  expect((await A.resetPassword(t.db, r2!.token, "third new pass")).ok).toBe(false);
  expect(await A.requestReset(t.db, "nobody@example.com", "1")).toBeNull();
});
test("P1-03 changing the password signs out other sessions only", async () => {
  const id = await t.user();
  const [here, there] = [await A.createSession(t.db, id), await A.createSession(t.db, id)];
  expect((await A.changePassword(t.db, id, "wrong", "new password", here)).ok).toBe(false);
  expect((await A.changePassword(t.db, id, "correct horse", "new password", here)).ok).toBe(true);
  expect(await A.sessionUser(t.db, here)).not.toBeNull();
  expect(await A.sessionUser(t.db, there)).toBeNull();
});
test("P1-12 a blocked customer cannot log in and loses live sessions; owners cannot be blocked", async () => {
  const id = await t.user({ email: "block@example.com" });
  const s = await A.createSession(t.db, id);
  await setBlocked(t.db, id, true);
  expect(await A.sessionUser(t.db, s)).toBeNull();
  expect(await A.login(t.db, "block@example.com", "correct horse", "2")).toMatchObject({ ok: false, errors: { form: expect.stringContaining("blocked") } });
  await setBlocked(t.db, id, false);
  expect((await A.login(t.db, "block@example.com", "correct horse", "2")).ok).toBe(true);
  const owner = await t.user({ email: "owner@example.com" }, "owner");
  await setBlocked(t.db, owner, true);
  expect((await A.login(t.db, "owner@example.com", "correct horse", "2")).ok).toBe(true);
});
test("repeated wrong passwords are stopped, even with the right one afterwards", async () => {
  await t.user({ email: "brute@example.com" });
  for (let i = 0; i < 8; i++) await A.login(t.db, "brute@example.com", "nope", "3");
  expect(await A.login(t.db, "brute@example.com", "correct horse", "3")).toMatchObject({ ok: false, errors: { form: expect.stringContaining("Too many") } });
});
