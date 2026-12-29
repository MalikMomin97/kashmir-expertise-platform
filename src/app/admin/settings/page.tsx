import Link from "next/link";
import { dailyAction, settingsAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Head } from "@/components/ui";
import { getSettings } from "@/lib/core/settings";
import { getDb, requireOwner } from "@/lib/server";
export const metadata = { title: "Settings" };
export default async function Page() {
  await requireOwner();
  const s = await getSettings(await getDb());
  return <><Head title="Settings"><Link className="btn-quiet" href="/admin/launch">Launch checklist</Link></Head><div className="grid items-start gap-5 lg:grid-cols-2"><section className="card"><ActionForm action={settingsAction} submit="Save settings" fields={[
    { name: "upiId", label: "Your UPI ID", optional: true, value: s.upiId, hint: "Customers see a scanner for this ID in their wallet. Check it carefully: payments go straight to it." }, { name: "upiName", label: "Name on the scanner", optional: true, value: s.upiName, hint: "Leave empty to use your business name." },
    { name: "topupMin", label: "Smallest top-up (₹)", inputMode: "decimal", value: String(s.topupMin / 100) }, { name: "topupMax", label: "Largest top-up (₹)", inputMode: "decimal", value: String(s.topupMax / 100) },
    { name: "businessName", label: "Business name on invoices", value: s.businessName }, { name: "address", label: "Address", rows: 2, value: s.address }, { name: "phone", label: "Phone", value: s.phone }, { name: "email", label: "Email", type: "email", value: s.email },
    { name: "gstin", label: "GSTIN", optional: true, value: s.gstin, hint: "Leave empty if you are not registered." }, { name: "gstRate", label: "GST included in your prices (%)", inputMode: "decimal", value: String(s.gstRate), hint: "One rate for everything, split as CGST and SGST. Check it with your accountant." }, { name: "invoiceNote", label: "Note on invoices", optional: true, rows: 2, value: s.invoiceNote },
    { name: "keepFilesDays", label: "Delete order files after (days)", inputMode: "numeric", value: String(s.keepFilesDays) }, { name: "keepIdentityDays", label: "Delete identity documents after (days)", inputMode: "numeric", value: String(s.keepIdentityDays) }]} /></section>
    <section className="card"><h2>Daily tasks</h2><p className="mb-4 mt-1 text-mute">Deletes old files, checks yesterday&apos;s payments and sends waiting emails. Online, this runs by itself every night.</p><ActionForm prefix="daily-" action={dailyAction} submit="Run now" quiet /></section></div></>;
}
