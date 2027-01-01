import Link from "next/link";
import { addStaffAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { PermissionBoxes } from "@/components/permission-boxes";
import { Empty, Head } from "@/components/ui";
import { listStaff, workers } from "@/lib/core/staff";
import { getDb, requireOwner } from "@/lib/server";
export const metadata = { title: "Staff" };
export default async function Page() {
  await requireOwner();
  const db = await getDb(), staff = await listStaff(db), open = new Map((await workers(db)).map((w) => [w.id, w.open]));
  return <><Head title="Staff" /><p className="-mt-4 mb-5 max-w-2xl text-mute">Each new order goes to the person with the fewest open orders. Only staff who can “See and work on orders” get them. Anyone who works on orders can hand one to someone else.</p><div className="grid items-start gap-5 lg:grid-cols-2"><section>{staff.length ? <ul className="list">{staff.map((s) => <li key={s.id}><Link className="block p-4 hover:bg-paper" href={`/admin/staff/${s.id}`}><span className="font-medium">{s.name}</span>{s.status === "blocked" ? <span className="text-danger"> · Blocked</span> : !s.confirmed && <span className="text-saffron"> · Password not set yet</span>}<span className="block break-words text-sm text-mute">{s.email} · {s.permissions.length} permissions</span><span className="mt-1 block text-sm font-medium">{open.has(s.id) ? `${open.get(s.id)} open orders` : "Does not get orders"}</span></Link></li>)}</ul> : <Empty>No staff yet.</Empty>}</section>
    <section className="card"><h2>Add staff</h2><p className="mb-4 mt-1 text-mute">They get an email with a link to set their own password.</p><ActionForm action={addStaffAction} submit="Add staff" fields={[{ name: "name", label: "Full name" }, { name: "email", label: "Email", type: "email" }, { name: "mobile", label: "Mobile number", type: "tel", inputMode: "tel" }]}><PermissionBoxes key={staff.length} on={["orders"]} /></ActionForm></section></div></>;
}
