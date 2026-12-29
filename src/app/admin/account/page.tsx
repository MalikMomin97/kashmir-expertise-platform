import { passwordAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { PASSWORD_FIELDS } from "@/components/password-fields";
import { Head } from "@/components/ui";
import { requireStaff } from "@/lib/server";
export const metadata = { title: "Account" };
export default async function Page() {
  const u = await requireStaff();
  return <><Head title="Account" /><section className="card max-w-xl"><h2>Change password</h2><p className="mb-4 text-mute">Signed in as {u.email}. This signs out your other devices.</p><ActionForm action={passwordAction} submit="Change password" fields={PASSWORD_FIELDS} /></section></>;
}
