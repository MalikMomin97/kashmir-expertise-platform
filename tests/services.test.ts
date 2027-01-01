import { beforeAll, expect, test } from "vitest";
import { startingPrice } from "../src/lib/core/pricing.ts";
import { categoriesOf, filterServices, listQuery, startAt, tiles } from "../src/lib/core/service-list.ts";
import { getService, listServices, saveService } from "../src/lib/core/services.ts";
import { setup } from "./helpers.ts";
let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { t = await setup(); });
const base = { code: "KE-0001", name: "New Passport Application", category: "Passport Services", description: "", active: true, sort: 1000, fields: [], documents: [], consent_text: "", approval_ref: "", pricing: { mode: "quote", basePaise: 0, minPaise: 0, unitLabel: "application", maxQuantity: 20 } };
const save = async (o: object = {}, id: string | null = null) => saveService(t.db, id, { ...base, ...o });

test("a service can start without an amount, and everything about it can be changed later", async () => {
  const r = await save(); if (!r.ok) throw new Error(JSON.stringify(r.errors));
  expect(startingPrice((await getService(t.db, r.id))!)).toBe("Price on request");
  expect((await save({ code: "KE-9", name: "Passport help", category: "My own category", pricing: { ...base.pricing, mode: "fixed", basePaise: 300000 } }, r.id)).ok).toBe(true);
  const s = (await getService(t.db, r.id))!;
  expect(s).toMatchObject({ code: "KE-9", name: "Passport help", category: "My own category" });
  expect(startingPrice(s)).toBe("₹3,000 / application"); // nothing can make it cost more, so no "From"
  expect(startingPrice(t.svc("Visiting cards"))).toMatch(/^From ₹/);
  expect((await save({ code: "", pricing: { ...base.pricing, mode: "fixed" } })).ok).toBe(false); // ₹0 is not a price
});
test("service IDs are not shared, but may be empty; a category is required", async () => {
  expect((await save({ code: "KE-0500" })).ok).toBe(true);
  expect(await save({ code: "KE-0500", name: "Other" })).toMatchObject({ ok: false, errors: { code: expect.anything() } });
  expect([(await save({ code: "" })).ok, (await save({ code: "" })).ok]).toEqual([true, true]);
  expect(await save({ code: "", category: " " })).toMatchObject({ ok: false, errors: { category: expect.anything() } });
});
test("a service that asks for documents still needs an approval, whatever its category", async () => {
  const documents = [{ key: "id", label: "Proof of identity", required: true }], o = { code: "", documents, consent_text: "I agree." };
  expect((await save(o)).ok).toBe(false);
  expect((await save({ ...o, active: false })).ok).toBe(true);
  expect((await save({ ...o, approval_ref: "Agency 12, 1 Jan 2027" })).ok).toBe(true);
});
test("the list is found by ID, words, category and missing amount; returning to it keeps only known filters", async () => {
  await save({ code: "KE-0701", name: "Spiral Binding", category: "Printing / Photocopy", pricing: { ...base.pricing, mode: "fixed", basePaise: 10000 } });
  const all = await listServices(t.db, false), names = (f: object) => filterServices(all, f).map((s) => s.name);
  expect(names({ q: "ke-0701" })).toEqual(["Spiral Binding"]);
  expect(names({ q: "binding photocopy" })).toEqual(["Spiral Binding"]);
  expect(names({ category: "Printing / Photocopy", price: "none" })).toEqual([]);
  expect(filterServices(all, { price: "none" }).every((s) => s.pricing.mode === "quote")).toBe(true);
  expect(categoriesOf(all).filter((c) => c === "Passport Services")).toHaveLength(1);
  expect(listQuery("category=Printing+%2F+Photocopy&page=2&saved=1&x=//evil").toString()).toBe("category=Printing+%2F+Photocopy&page=2");
});
test("customers find services by group, and a service can be moved to another group", async () => {
  const r = await save({ code: "KE-0801", section: "Govt Forms" }); if (!r.ok) throw new Error();
  const inGroup = async (group: string) => filterServices(tiles(await listServices(t.db, true)), { group }).some((s) => s.id === r.id);
  expect([await inGroup("Govt Forms"), await inGroup("Online Forms")]).toEqual([true, false]);
  expect((await save({ code: "KE-0801", section: "Online Forms" }, r.id)).ok).toBe(true);
  expect([await inGroup("Govt Forms"), await inGroup("Online Forms")]).toEqual([false, true]);
  expect(await save({ code: "", section: "Nonsense" })).toMatchObject({ ok: false, errors: { section: expect.anything() } });
  expect(startAt("Nonsense", "x", "y")).toEqual({ group: "", category: "x", q: "y" });
  expect((await listServices(t.db, false)).find((s) => s.name === "New PAN card")!.section).toBe("Govt Forms");
});
