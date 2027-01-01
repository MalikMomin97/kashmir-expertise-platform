import { z } from "zod";
import { json, type Db } from "./db.ts";
import { log } from "./events.ts";
import { startingPrice } from "./pricing.ts";
import { fail, type Result } from "./auth.ts";
import { SECTIONS, type Service } from "./types.ts";

const paise = z.number({ error: "Enter a price." }).int().min(0, "Prices cannot be negative.").max(100_000_000, "That price is too large.");
export const serviceSchema = z.object({
  name: z.string().trim().min(2, "Enter a service name.").max(100),
  code: z.string().trim().max(20, "Keep the service ID under 20 characters.").default(""),
  section: z.enum(SECTIONS, { error: "Choose where customers find this." }).default("Other Services"),
  category: z.string().trim().min(2, "Enter a category.").max(60, "Keep the category under 60 characters."),
  description: z.string().trim().max(500),
  active: z.boolean(),
  sort: z.number().int().min(0).max(9999).catch(0),
  pricing: z.object({
    mode: z.enum(["fixed", "area", "quote"]), basePaise: paise, minPaise: paise,
    unitLabel: z.string().trim().min(1, "Enter what one unit is, such as “banner”.").max(40),
    maxQuantity: z.number({ error: "Enter the largest quantity." }).int().min(1).max(100000),
  }),
  fields: z.array(z.object({
    key: z.string().regex(/^[a-z0-9_]{1,40}$/), label: z.string().trim().min(1, "Every option needs a name.").max(60),
    type: z.enum(["select", "text"]), required: z.boolean(),
    options: z.array(z.object({ label: z.string().trim().min(1, "Every choice needs a name.").max(80), addPaise: paise })).max(30),
  })).max(15),
  documents: z.array(z.object({ key: z.string().regex(/^[a-z0-9_]{1,40}$/), label: z.string().trim().min(1, "Every document needs a name.").max(80), required: z.boolean() })).max(15).default([]),
  consent_text: z.string().trim().max(1000).default(""), approval_ref: z.string().trim().max(500).default(""),
}).superRefine((s, c) => {
  const issue = (message: string) => c.addIssue({ code: "custom", path: ["fields"], message });
  if (new Set(s.fields.map((f) => f.key)).size !== s.fields.length) issue("Two options share the same key. Remove one and add it again.");
  if (s.documents.length && s.active && s.approval_ref.length < 5) c.addIssue({ code: "custom", path: ["approval_ref"], message: "Record who approved this, the reference and the date before switching it on." });
  if (s.documents.length && !s.consent_text) c.addIssue({ code: "custom", path: ["consent_text"], message: "Add the consent the customer must give." });
  if (new Set(s.documents.map((x) => x.key)).size !== s.documents.length) issue("Two documents share the same key. Remove one and add it again.");
  for (const f of s.fields) {
    if (f.type !== "select") continue;
    if (!f.options.length) issue(`Add at least one choice to “${f.label}”.`);
    if (new Set(f.options.map((o) => o.label)).size !== f.options.length) issue(`“${f.label}” has two choices with the same name.`);
  }
  if (s.pricing.mode !== "quote" && s.pricing.basePaise === 0 && s.active) c.addIssue({ code: "custom", path: ["basePaise"], message: "Enter a price above ₹0, or switch the service off." });
});

export async function saveService(db: Db, id: string | null, raw: unknown, by: string | null = null): Promise<Result<{ id: string }>> {
  const p = serviceSchema.safeParse(raw);
  if (!p.success) { const i = p.error.issues[0]; return fail(String(i.path[0] === "pricing" ? i.path[1] : i.path[0] ?? "form"), i.message); }
  const d = p.data;
  const v = [d.name, d.category, d.description, json(d.pricing), json(d.fields), d.active, d.sort, json(d.documents), d.consent_text, d.approval_ref, d.code, d.section];
  return db.tx(async (q) => {
  // Two services may not share an ID. The unique index settles the rare race.
  if (d.code && (await q.query("select 1 from services where code=$1 and ($2::uuid is null or id<>$2::uuid)", [d.code, id])).length) return fail("code", "Another service already has this ID.");
  const [old] = id ? await q.query<Service>("select * from services where id=$1 for update", [id]) : [];
  const [r] = id
    ? await q.query("update services set name=$1,category=$2,description=$3,pricing=$4::text::jsonb,fields=$5::text::jsonb,active=$6,sort=$7,documents=$8::text::jsonb,consent_text=$9,approval_ref=$10,code=$11,section=$12,updated_at=now() where id=$13 returning id", [...v, id])
    : await q.query("insert into services(name,category,description,pricing,fields,active,sort,documents,consent_text,approval_ref,code,section) values ($1,$2,$3,$4::text::jsonb,$5::text::jsonb,$6,$7,$8::text::jsonb,$9,$10,$11,$12) returning id", v);
  if (!r) return fail("form", "This service no longer exists.");
  if (by) await log(q, by, old ? "Changed service" : "Added service", d.name, `${old ? `${startingPrice(old)}, ${old.active ? "on" : "off"} → ` : ""}${startingPrice(d)}, ${d.active ? "on" : "off"}${d.approval_ref ? `. Approval: ${d.approval_ref}` : ""}`);
  return { ok: true as const, id: r.id as string };
  });
}
/** Orders point at their service, so one that has been used can only be switched off. */
export async function deleteService(db: Db, id: string, by: string): Promise<Result<object>> {
  if (!z.uuid().safeParse(id).success) return fail("form", "This service no longer exists.");
  return db.tx(async (q) => {
    const [s] = await q.query<Service>("select * from services where id=$1 for update", [id]);
    if (!s) return fail("form", "This service no longer exists.");
    const [used] = await q.query("select 1 from orders where service_id=$1 limit 1", [id]);
    if (used) return fail("form", "Customers have orders or drafts for this service, so it can’t be deleted. To hide it, choose Edit and untick “Customers can order this”.");
    await q.query("delete from services where id=$1", [id]);
    await log(q, by, "Deleted service", s.name, `${startingPrice(s)}, ${s.active ? "on" : "off"}`);
    return { ok: true as const };
  });
}
/** Goes through `saveService`, so a service that is not ready (no price, no approval) cannot be switched on. */
export async function setServiceActive(db: Db, id: string, active: boolean, by: string) {
  const s = await getService(db, id);
  return s ? saveService(db, id, { ...s, active }, by) : fail("form", "This service no longer exists.");
}
export const listServices = (db: Db, activeOnly: boolean) =>
  db.query<Service>("select * from services where active or not $1::boolean order by sort, name", [activeOnly]);
export async function getService(db: Db, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return (await db.query<Service>("select * from services where id=$1", [id]))[0] ?? null;
}

const sel = (key: string, label: string, ...o: [string, number][]) =>
  ({ key, label, type: "select" as const, required: true, options: o.map(([l, r]) => ({ label: l, addPaise: r * 100 })) });
const txt = (key: string, label: string, required = false) => ({ key, label, type: "text" as const, required, options: [] });
const price = (mode: "fixed" | "area" | "quote", base: number, unitLabel: string, min = 0, maxQuantity = 500) =>
  ({ mode, basePaise: base * 100, minPaise: min * 100, unitLabel, maxQuantity });

/** Sample catalogue from SRS section 4. Prices are placeholders for the owner to replace. */
export const SAMPLE = [
  { name: "Visiting cards", category: "Cards", description: "Printed visiting cards in packs of 100.", pricing: price("fixed", 200, "pack of 100"), fields: [sel("paper", "Paper", ["Standard 300 gsm", 0], ["Premium 350 gsm", 80]), sel("sides", "Sides", ["One side", 0], ["Two sides", 60]), sel("finish", "Finish", ["Plain", 0], ["Matt lamination", 50], ["Gloss lamination", 50]), txt("text", "Name and details to print")] },
  { name: "Plastic cards", category: "Cards", description: "Durable plastic cards for staff IDs, membership and loyalty.", pricing: price("fixed", 60, "card"), fields: [sel("sides", "Sides", ["One side", 0], ["Two sides", 20])] },
  { name: "Bill books", category: "Printing", description: "A5 bill books with your shop details.", pricing: price("fixed", 180, "book"), fields: [sel("copies", "Copies", ["1+1", 0], ["1+2", 50], ["1+3", 100]), txt("serial", "Starting serial number")] },
  { name: "Letterheads", category: "Printing", description: "A4 letterheads in packs of 100.", pricing: price("fixed", 350, "pack of 100"), fields: [sel("paper", "Paper", ["90 gsm", 0], ["100 gsm bond", 100])] },
  { name: "Flex banner", category: "Printing", description: "Large-format flex printing, priced by size.", pricing: price("area", 15, "banner", 150), fields: [sel("material", "Material", ["Normal flex", 0], ["Star flex", 15]), sel("finish", "Finishing", ["Eyelets", 0], ["Plain cut", 0])] },
  { name: "Sign and acrylic boards", category: "Printing", description: "Custom boards made and installed. We send you a quote first.", pricing: price("quote", 0, "board"), fields: [txt("size", "Approximate size", true), sel("material", "Material", ["Acrylic", 0], ["Flex with frame", 0], ["Not sure", 0]), sel("install", "Installation", ["Needed", 0], ["Not needed", 0]), txt("place", "Installation address")] },
  { name: "Graphic design", category: "Design", description: "Designs for print or social media.", pricing: price("fixed", 300, "design"), fields: [sel("type", "Design type", ["Social media post", 0], ["Banner or poster", 200], ["Logo", 700]), txt("brief", "What should it say and show?", true)] },
  { name: "Photo frames and mats", category: "Gifts", description: "Personalised frames, prayer mats and velvet mats.", pricing: price("fixed", 400, "piece"), fields: [sel("item", "Item", ["Photo frame", 0], ["Prayer mat", 300], ["Velvet mat", 200]), sel("size", "Size", ["Small", 0], ["Medium", 150], ["Large", 350]), txt("text", "Name or message to add")] },
] as const;

export async function seedServices(db: Db) {
  const [c] = await db.query("select count(*)::int n from services where documents='[]'");
  if (c.n) return 0;
  for (const [i, s] of SAMPLE.entries()) {
    const r = await saveService(db, null, { ...s, section: ({ Design: "Designing", Gifts: "Gift Items" } as Record<string, string>)[s.category] ?? "Printing Service", active: true, sort: (i + 1) * 10 });
    if (!r.ok) throw new Error(`${s.name}: ${JSON.stringify(r.errors)}`);
  }
  return SAMPLE.length;
}
