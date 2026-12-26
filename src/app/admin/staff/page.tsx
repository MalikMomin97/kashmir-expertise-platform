import Link from "next/link";
import { addStaffAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { PermissionBoxes } from "@/components/permission-boxes";
import { Empty, Head } from "@/components/ui";
import { listStaff } from "@/lib/core/staff";
import { getDb, requireOwner } from "@/lib/server";
export const metadata = { title: "Staff" };
export default async function Page() {
  await requireOwner();
  const staff = await listStaff(await getDb());
  return <><Head title="Staff" /><div className="grid items-start gap-5 lg:grid-cols-2"><section>{staff.length ? <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">{staff.map((s) => <li key={s.id}><Link className="block p-4 hover:bg-paper" href={`/admin/staff/${s.id}`}><span className="font-medium">{s.name}</span>{s.status === "blocked" && <span className="text-danger"> · Blocked</span>}<span className="block break-words text-sm text-mute">{s.email} · {s.permissions.length} permissions · Two-step login {s.two_step ? "on" : "off"}</span></Link></li>)}</ul> : <Empty>No staff yet.</Empty>}</section>
    <section className="card"><h2 className="mb-4">Add staff</h2><ActionForm action={addStaffAction} submit="Add staff" fields={[{ name: "name", label: "Full name" }, { name: "email", label: "Email", type: "email" }, { name: "mobile", label: "Mobile number", type: "tel", inputMode: "tel" }]}><PermissionBoxes on={["orders"]} /></ActionForm></section></div></>;
}
