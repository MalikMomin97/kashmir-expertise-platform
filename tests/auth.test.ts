import { beforeAll, expect, test } from "vitest";
import * as A from "../src/lib/core/auth.ts";
import { setBlocked } from "../src/lib/core/orders.ts";
import { setup } from "./helpers.ts";
let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { t = await setup(); });
const reg = (o: object) => A.register(t.db, { name: "Aa Bb", mobile: "9000000001", email: "dup@example.com", shop_name: "", password: "Long-enough1", ...o });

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
  expect((await A.resetPassword(t.db, r!.token, "Brand-new-pass1")).ok).toBe(true);
  expect((await A.resetPassword(t.db, r!.token, "Again-new-pass1")).ok).toBe(false);
  expect(await A.sessionUser(t.db, s)).toBeNull();
  expect((await A.login(t.db, "reset@example.com", "Brand-new-pass1", "1")).ok).toBe(true);
  const r2 = await A.requestReset(t.db, "reset@example.com", "1");
  await t.db.query("update password_resets set expires_at=now() - interval '1 minute'");
  expect((await A.resetPassword(t.db, r2!.token, "Third-new-pass1")).ok).toBe(false);
  expect(await A.requestReset(t.db, "nobody@example.com", "1")).toBeNull();
});
test("P1-03 changing the password signs out other sessions only", async () => {
  const id = await t.user();
  const [here, there] = [await A.createSession(t.db, id), await A.createSession(t.db, id)];
  expect((await A.changePassword(t.db, id, "wrong", "New-secret-9", here)).ok).toBe(false);
  expect((await A.changePassword(t.db, id, "Correct-horse1", "New-secret-9", here)).ok).toBe(true);
  expect(await A.sessionUser(t.db, here)).not.toBeNull();
  expect(await A.sessionUser(t.db, there)).toBeNull();
});
test("P1-12 a blocked customer cannot log in and loses live sessions; owners cannot be blocked", async () => {
  const id = await t.user({ email: "block@example.com" });
  const s = await A.createSession(t.db, id);
  await setBlocked(t.db, id, true);
  expect(await A.sessionUser(t.db, s)).toBeNull();
  expect(await A.login(t.db, "block@example.com", "Correct-horse1", "2")).toMatchObject({ ok: false, errors: { form: expect.stringContaining("blocked") } });
  await setBlocked(t.db, id, false);
  expect((await A.login(t.db, "block@example.com", "Correct-horse1", "2")).ok).toBe(true);
  const owner = await t.user({ email: "owner@example.com" }, "owner");
  await setBlocked(t.db, owner, true);
  expect((await A.login(t.db, "owner@example.com", "Correct-horse1", "2")).ok).toBe(true);
});
test("repeated wrong passwords are stopped, even with the right one afterwards", async () => {
  await t.user({ email: "brute@example.com" });
  for (let i = 0; i < 8; i++) await A.login(t.db, "brute@example.com", "nope", "3");
  expect(await A.login(t.db, "brute@example.com", "Correct-horse1", "3")).toMatchObject({ ok: false, errors: { form: expect.stringContaining("Too many") } });
});

test("a stranger's wrong guesses do not lock the real person out", async () => {
  await t.user({ email: "lock@example.com" });
  for (let i = 0; i < 9; i++) await A.login(t.db, "lock@example.com", "nope", "stranger");
  expect((await A.login(t.db, "lock@example.com", "Correct-horse1", "stranger")).ok).toBe(false);
  expect((await A.login(t.db, "lock@example.com", "Correct-horse1", "home")).ok).toBe(true);
});
test("five wrong guesses are allowed, the sixth try is stopped", async () => {
  await t.user({ email: "five@example.com" });
  for (let i = 0; i < 4; i++) await A.login(t.db, "five@example.com", "nope", "9");
  expect((await A.login(t.db, "five@example.com", "Correct-horse1", "9")).ok).toBe(true);
  for (let i = 0; i < 5; i++) await A.login(t.db, "five@example.com", "nope", "9");
  expect((await A.login(t.db, "five@example.com", "Correct-horse1", "9")).ok).toBe(false);
});
test("guessing one account from many addresses is stopped", async () => {
  await t.user({ email: "many@example.com" });
  for (let i = 0; i < 100; i++) await A.login(t.db, "many@example.com", "nope", "ip" + i);
  expect((await A.login(t.db, "many@example.com", "Correct-horse1", "fresh")).ok).toBe(false);
}, 60000);
test("weak passwords are refused and strong ones accepted", () => {
  for (const p of ["12345678", "password", "aaaaaaaa", "Abcdefgh", "abcdefg1!", "ABCDEFG1!", "Abcdefgh1", "Password1!", "Kashmir@123"]) expect(A.passwordSchema.safeParse(p).success, p).toBe(false);
  for (const p of ["Sonwar#4821", "Chinar-tree7", A.newPassword()]) expect(A.passwordSchema.safeParse(p).success, p).toBe(true);
});
test("owner and staff are signed out after a day, customers after two weeks", async () => {
  const owner = await t.user({ email: "day@example.com" }, "owner"), cust = await t.user({ email: "fortnight@example.com" });
  const a = await A.createSession(t.db, owner), b = await A.createSession(t.db, cust);
  expect((await A.sessionUser(t.db, a))?.id).toBe(owner);
  await t.db.query("update sessions set created_at = now() - interval '25 hours'");
  expect(await A.sessionUser(t.db, a)).toBeNull();
  expect((await A.sessionUser(t.db, b))?.id).toBe(cust);
});
test("a new customer cannot sign in until they open the emailed link; each link works once", async () => {
  const r = await A.register(t.db, { name: "New One", mobile: "9000000555", email: "new@example.com", shop_name: "", password: "Chinar-tree7" }, "customer", false);
  if (!r.ok) throw new Error("register");
  expect(await A.sessionUser(t.db, await A.createSession(t.db, r.userId))).toBeNull();
  expect((await A.login(t.db, "new@example.com", "wrong", "5")).confirm).toBeUndefined();
  const tried = await A.login(t.db, "new@example.com", "Chinar-tree7", "5");
  expect(tried).toMatchObject({ ok: false, confirm: r.userId, errors: { form: A.UNCONFIRMED } });
  const c = await A.startEmailCheck(t.db, r.userId);
  expect(await A.confirmEmail(t.db, "not-a-real-link")).toBeNull();
  expect(await A.confirmEmail(t.db, c!.token)).toEqual({ id: r.userId, role: "customer" });
  expect(await A.confirmEmail(t.db, c!.token)).toBeNull();
  expect((await A.login(t.db, "new@example.com", "Chinar-tree7", "5")).ok).toBe(true);
  expect(await A.startEmailCheck(t.db, r.userId)).toBeNull();
});
test("a new customer sets their own password from the emailed link and can then sign in", async () => {
  const r = await A.register(t.db, { name: "Link One", mobile: "9000000577", email: "link@example.com", shop_name: "", password: A.newPassword() }, "customer", false); if (!r.ok) throw new Error();
  const i = (await A.startInvite(t.db, r.userId))!;
  expect((await A.login(t.db, "link@example.com", "Chinar-tree7", "31")).ok).toBe(false);
  expect((await A.resetPassword(t.db, i.token, "Chinar-tree7")).ok).toBe(true);
  expect(await A.login(t.db, "link@example.com", "Chinar-tree7", "31")).toMatchObject({ ok: true, role: "customer" });
  expect((await A.resetPassword(t.db, i.token, "Walnut-wood8!")).ok).toBe(false);
});
test("an old link stops working, links are limited, and a password reset also confirms the email", async () => {
  const r = await A.register(t.db, { name: "Slow One", mobile: "9000000556", email: "slow@example.com", shop_name: "", password: "Chinar-tree7" }, "customer", false);
  if (!r.ok) throw new Error("register");
  const c = await A.startEmailCheck(t.db, r.userId);
  await t.db.query("update email_checks set expires_at = now() - interval '1 minute'");
  expect(await A.confirmEmail(t.db, c!.token)).toBeNull();
  for (let i = 0; i < 3; i++) expect(await A.startEmailCheck(t.db, r.userId)).not.toBeNull();
  expect(await A.startEmailCheck(t.db, r.userId)).toBeNull();
  const reset = await A.requestReset(t.db, "slow@example.com", "6");
  expect((await A.resetPassword(t.db, reset!.token, "Walnut-wood8!")).ok).toBe(true);
  expect((await A.login(t.db, "slow@example.com", "Walnut-wood8!", "6")).ok).toBe(true);
});
test("accounts never confirmed are removed after a day; confirmed ones and fresh ones stay", async () => {
  const mk = async (n: number, ok: boolean) => { const r = await A.register(t.db, { name: "Temp", mobile: `90000006${n}0`, email: `temp${n}@example.com`, shop_name: "", password: "Chinar-tree7" }, "customer", ok); if (!r.ok) throw new Error("register"); return r.userId; };
  const old = await mk(1, false), fresh = await mk(2, false), kept = await mk(3, true);
  await t.db.query("update users set created_at = now() - interval '25 hours' where id = any($1::uuid[])", [[old, kept]]);
  await A.dropUnconfirmed(t.db);
  const left = (await t.db.query("select id from users where id = any($1::uuid[])", [[old, fresh, kept]])).map((x) => x.id);
  expect(left.sort()).toEqual([fresh, kept].sort());
  expect((await A.register(t.db, { name: "Real Owner", mobile: "9000000610", email: "temp1@example.com", shop_name: "", password: "Chinar-tree7" })).ok).toBe(true);
});
