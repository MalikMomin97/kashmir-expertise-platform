import { Head } from "@/components/ui";
import { rupees } from "@/lib/core/pricing";
import type { Difference } from "@/lib/core/gateway";
import { getSettings } from "@/lib/core/settings";
import { day } from "@/lib/format";
import { paymentMode } from "@/lib/payments";
import { getDb, requireOwner } from "@/lib/server";
export const metadata = { title: "Launch checklist" };
export default async function Page() {
  const u = await requireOwner(), db = await getDb(), e = process.env, s = await getSettings(db);
  const [n] = await db.query("select (select count(*)::int from topups where provider='test') tests, (select count(*)::int from services where active and updated_at < (select min(created_at) from users where role='owner') + interval '1 minute') untouched, (select count(*)::int from emails where status='failed') failed");
  const checks = await db.query<{ day: Date; payments: number; matched: number; differences: Difference[] }>("select day,payments,matched,differences from payment_checks order by day desc limit 14");
  const items: [boolean, string, string][] = [
    [!!e.DATABASE_URL, "Online database", "Set DATABASE_URL to your Supabase database."], [!!(e.SUPABASE_URL && e.SUPABASE_SECRET_KEY), "Private file storage", "Set SUPABASE_URL and SUPABASE_SECRET_KEY."],
    [(e.APP_URL ?? "").startsWith("https://"), "Secure web address", "Set APP_URL to your https:// address."], [!!e.SMTP_URL, "Email sending", "Set SMTP_URL and MAIL_FROM."],
    [paymentMode() === "razorpay" && !!e.RAZORPAY_WEBHOOK_SECRET, "Razorpay keys and webhook", "Set the three RAZORPAY_ values."], [!!e.RAZORPAY_KEY_ID?.startsWith("rzp_live_"), "Live payment keys", "Replace the Razorpay test key with the live one after testing."],
    [!!e.CRON_SECRET, "Nightly tasks", "Set CRON_SECRET."], [u.two_step, "Two-step login on your account", "Turn it on under Account."],
    [n.tests === 0, "No pretend money", `${n.tests} test top-ups are in this database. Start the live platform with a new, empty database.`], [n.untouched === 0, "Your own prices", `${n.untouched} services still have sample prices. Open and save each one.`], [n.failed === 0, "Emails arriving", `${n.failed} emails could not be sent.`]];
  const by = ["Try one real top-up, order, cancellation and refund.", "Restore a database backup once, to be sure it works.", `Ask your accountant about GST and invoices. GSTIN now: ${s.gstin || "none"}.`, "Have someone qualified read the terms, privacy and refund pages.", "Ask your payment company or accountant whether the prepaid wallet needs any approval."];
  return <><Head title="Launch checklist" /><div className="grid items-start gap-5 lg:grid-cols-2"><section className="card"><h2 className="mb-2">Checked automatically</h2><ul className="divide-y divide-line">{items.map(([ok, t, fix]) => <li key={t} className="py-3"><span className={`font-medium ${ok ? "text-pine" : "text-danger"}`}>{ok ? "Done" : "To do"}</span> · {t}{!ok && <span className="block text-mute">{fix}</span>}</li>)}</ul></section>
    <div className="space-y-5"><section className="card"><h2 className="mb-2">Only you can check</h2><ul className="list-disc space-y-2 pl-5">{by.map((x) => <li key={x}>{x}</li>)}</ul></section>
    <section className="card"><h2 className="mb-2">Daily payment checks</h2>{checks.length ? <ul className="divide-y divide-line">{checks.map((c) => <li key={+new Date(c.day)} className="py-3"><p>{day(c.day)}: {c.matched} of {c.payments} payments match</p>{c.differences.map((d, i) => <p key={i} className="break-words text-saffron">{d.payment}, {rupees(d.paise)}: {d.problem}</p>)}</li>)}</ul> : <p className="text-mute">These start once Razorpay is connected.</p>}</section></div></div></>;
}
