import { z } from "zod";
import { json, type Db, type Q } from "./db.ts";
import { fail, zodErrors, type Result } from "./auth.ts";
import { log } from "./events.ts";
import { SHOP_UPI } from "./upi.ts";
import { parseRupees } from "./wallet.ts";

export type Settings = { topupMin: number; topupMax: number; upiId: string; upiName: string; businessName: string; address: string; phone: string; email: string; gstin: string; gstRate: number; invoiceNote: string; keepFilesDays: number; keepIdentityDays: number };
export const DEFAULTS: Settings = {
  topupMin: 10_000, topupMax: 1_000_000, upiId: SHOP_UPI, upiName: "", businessName: "Kashmir Expertise", address: "Near IC Advertisers, Palpora Sonwar, Srinagar 190001, Jammu and Kashmir",
  phone: "+91 80825 90076", email: "kashmirexpertise@gmail.com", gstin: "", gstRate: 0, invoiceNote: "", keepFilesDays: 90, keepIdentityDays: 30,
};
export const getSettings = async (q: Q): Promise<Settings> => ({ ...DEFAULTS, ...(await q.query("select value from settings"))[0]?.value });

const money = z.string().transform((s, c) => { const p = parseRupees(s); if (!p) { c.addIssue({ code: "custom", message: "Enter an amount above ₹0." }); return z.NEVER; } return p; });
const days = z.coerce.number("Enter a number of days.").int().min(1, "Enter at least 1 day.").max(3650);
const schema = z.object({
  topupMin: money, topupMax: money,
  upiId: z.string().trim().regex(/^([A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9]{1,63})?$/, "Enter a UPI ID like name@okaxis, or leave it empty.").default(""), upiName: z.string().trim().max(80).default(""),
  businessName: z.string().trim().min(2, "Enter the business name.").max(120), address: z.string().trim().min(5, "Enter the address.").max(300),
  phone: z.string().trim().max(30), email: z.email("Enter a valid email address."),
  gstin: z.string().trim().toUpperCase().regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d])?$/, "Enter the 15-character GSTIN, or leave it empty."),
  gstRate: z.coerce.number("Enter a percentage.").min(0).max(40), invoiceNote: z.string().trim().max(500), keepFilesDays: days, keepIdentityDays: days,
});
export async function saveSettings(db: Db, by: string, raw: unknown): Promise<Result> {
  const p = schema.safeParse(raw);
  if (!p.success) return zodErrors(p.error);
  const s = p.data;
  if (s.topupMin > s.topupMax) return fail("topupMax", "The largest top-up must be above the smallest.");
  if (s.topupMax > 50_000_000) return fail("topupMax", "Use ₹5,00,000 or less.");
  if (!s.gstin && s.gstRate) return fail("gstRate", "Add a GSTIN before charging GST.");
  await db.tx(async (q) => {
    const old = await getSettings(q);
    await q.query("update settings set value=$1::text::jsonb", [json(s)]);
    const changed = (Object.keys(s) as (keyof Settings)[]).filter((k) => old[k] !== s[k]).map((k) => `${k}: ${old[k] || "empty"} → ${s[k] || "empty"}`);
    if (changed.length) await log(q, by, "Changed settings", "Settings", changed.join("; "));
  });
  return { ok: true };
}
