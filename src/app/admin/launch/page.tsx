import { Head } from "@/components/ui";
import { getSettings } from "@/lib/core/settings";
import { getDb, requireOwner } from "@/lib/server";
export const metadata = { title: "Launch checklist" };
export default async function Page() {
  const u = await requireOwner(), db = await getDb(), e = process.env, s = await getSettings(db);
  const [n] = await db.query("select (select count(*)::int from services where active and updated_at < (select min(created_at) from users where role='owner') + interval '1 minute') untouched");
  const items: [boolean, string, string][] = [
    [!!e.DATABASE_URL, "Online database", "Set DATABASE_URL to your Supabase database."], [!!(e.SUPABASE_URL && e.SUPABASE_SECRET_KEY), "Private file storage", "Set SUPABASE_URL and SUPABASE_SECRET_KEY."],
    [(e.APP_URL ?? "").startsWith("https://"), "Secure web address", "Set APP_URL to your https:// address."], [!!e.SMTP_URL, "Email sending", "Set SMTP_URL and MAIL_FROM."],
    [!!s.upiId, "UPI scanner", "Add your UPI ID in Settings, so customers can pay you."],
    [!!e.CRON_SECRET, "Nightly tasks", "Set CRON_SECRET."],
    [n.untouched === 0, "Your own prices", `${n.untouched} services still have sample prices. Open and save each one.`]];
  const by = ["Try one real order: pay it with the scanner, mark it as paid, then cancel it and return the money.", "Restore a database backup once, to be sure it works.", `Ask your accountant about GST and invoices. GSTIN now: ${s.gstin || "none"}.`, "Have someone qualified read the terms, privacy and refund pages."];
  return <><Head title="Launch checklist" /><div className="grid items-start gap-5 lg:grid-cols-2"><section className="card"><h2 className="mb-2">Checked automatically</h2><ul className="divide-y divide-line">{items.map(([ok, t, fix]) => <li key={t} className="py-3"><span className={`font-medium ${ok ? "text-pine" : "text-danger"}`}>{ok ? "Done" : "To do"}</span> · {t}{!ok && <span className="block text-mute">{fix}</span>}</li>)}</ul></section>
    <div className="space-y-5"><section className="card"><h2 className="mb-2">Only you can check</h2><ul className="list-disc space-y-2 pl-5">{by.map((x) => <li key={x}>{x}</li>)}</ul></section></div></div></>;
}
