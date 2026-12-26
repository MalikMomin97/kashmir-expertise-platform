import { notFound } from "next/navigation";
import { staffAccessAction, staffChangeAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { PermissionBoxes } from "@/components/permission-boxes";
import { Head } from "@/components/ui";
import { listStaff } from "@/lib/core/staff";
import { getDb, requireOwner } from "@/lib/server";
export const metadata = { title: "Staff member" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await params, s = (await listStaff(await getDb())).find((x) => x.id === id);
  if (!s) notFound();
  const button = (what: string, label: string) => <form action={staffChangeAction}><input type="hidden" name="id" value={s.id} /><button className="btn-quiet" name="what" value={what}>{label}</button></form>;
  return <><Head title={s.name}>{s.status === "blocked" ? button("unblock", "Unblock") : button("block", "Block")}</Head><p className="-mt-4 mb-5 break-words text-mute">{s.email} · {s.mobile}{s.status === "blocked" && " · Blocked, cannot sign in"}</p>
    <section className="card max-w-lg"><ActionForm action={staffAccessAction} submit="Save access" hidden={{ id: s.id }}><PermissionBoxes key={s.permissions.join()} on={s.permissions} /></ActionForm></section>
    {s.two_step && <section className="card mt-5 max-w-lg"><h2>Lost phone?</h2><p className="mb-3 mt-1 text-mute">This turns off their two-step login and signs them out, so they can set it up again.</p>{button("two-step", "Reset two-step login")}</section>}</>;
}
