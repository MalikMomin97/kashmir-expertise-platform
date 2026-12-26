import { ActionForm } from "@/components/form";
import { Head } from "@/components/ui";
import { requireCustomer } from "@/lib/server";
import { passwordAction, profileAction } from "@/app/actions";
import { PASSWORD_FIELDS } from "@/components/password-fields";
export const metadata = { title: "Profile" };
export default async function Page() {
  const u = await requireCustomer();
  return <><Head title="Profile" /><div className="grid gap-5 lg:grid-cols-2">
    <section className="card"><h2>Your details</h2><p className="mb-4 text-mute">Signed in as {u.email}</p>
      <ActionForm action={profileAction} submit="Save profile" fields={[{ name: "name", label: "Full name", autoComplete: "name", value: u.name }, { name: "mobile", label: "Mobile number", type: "tel", inputMode: "tel", autoComplete: "tel", value: u.mobile }, { name: "shop_name", label: "Shop name", optional: true, value: u.shop_name ?? "" }]} /></section>
    <section className="card"><h2>Change password</h2><p className="mb-4 text-mute">This signs out your other devices.</p><ActionForm action={passwordAction} submit="Change password" fields={PASSWORD_FIELDS} /></section>
  </div></>;
}
