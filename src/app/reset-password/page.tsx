import { PASSWORD_HINT } from "@/lib/core/auth";
import Link from "next/link";
import { AuthPage } from "@/components/auth-page";
import { ActionForm } from "@/components/form";
import { resetAction } from "../actions";
export const metadata = { title: "Choose a new password", referrer: "no-referrer" as const };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <AuthPage title="Choose a new password" intro="This signs you out on every device." footer={<Link className="link" href="/forgot-password">Request a new link</Link>}>
    <ActionForm action={resetAction} submit="Save new password" hidden={{ token: typeof token === "string" ? token : "" }} fields={[
      { name: "password", label: "New password", type: "password", autoComplete: "new-password", hint: PASSWORD_HINT },
      { name: "confirm", label: "Confirm new password", type: "password", autoComplete: "new-password" }]} />
  </AuthPage>;
}
