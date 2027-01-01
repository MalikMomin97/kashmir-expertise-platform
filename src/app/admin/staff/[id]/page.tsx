import { notFound } from "next/navigation";
import { staffAccessAction, staffChangeAction, staffLinkAction } from "@/app/actions";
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
    {!s.confirmed && <p className="mb-5 max-w-lg rounded-lg bg-tint p-3">This person has not opened the link in their email yet, so they cannot sign in or get orders. If they do not do it within 7 days, this account is removed.</p>}
    <section className="card max-w-lg"><ActionForm action={staffAccessAction} submit="Save access" hidden={{ id: s.id }}><PermissionBoxes key={s.permissions.join()} on={s.permissions} /></ActionForm></section>
    {s.status === "active" && <section className="card mt-5 max-w-lg"><h2>Password</h2><p className="mb-4 mt-1 text-mute">{s.confirmed ? "If they have lost their password, send a link to choose a new one. The old password works until they do." : "If the email is lost or too old, send a new one. Earlier links stop working."}</p><ActionForm prefix="link-" action={staffLinkAction} submit="Send password link" quiet hidden={{ id: s.id }} /></section>}</>;
}
