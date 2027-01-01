import Link from "next/link";
import { AuthPage } from "@/components/auth-page";
import { ActionForm } from "@/components/form";
import { PASSWORD_HINT } from "@/lib/core/auth";
import { resetAction } from "../actions";
export const metadata = { title: "Set your password", referrer: "no-referrer" as const };
/** Opened from the email a new staff member gets. Saving also confirms their email. */
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <AuthPage title="Set your password" intro="Choose a password for your staff account. You will use it with your email to sign in." footer={<Link className="link" href="/forgot-password">Link expired? Get a new one</Link>}>
    <ActionForm action={resetAction} submit="Save password" hidden={{ token: typeof token === "string" ? token : "", first: "1" }} fields={[
      { name: "password", label: "Password", type: "password", autoComplete: "new-password", hint: PASSWORD_HINT },
      { name: "confirm", label: "Confirm password", type: "password", autoComplete: "new-password" }]} />
  </AuthPage>;
}
