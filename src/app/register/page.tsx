import { PASSWORD_HINT } from "@/lib/core/auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/auth-page";
import { ActionForm } from "@/components/form";
import { currentUser } from "@/lib/server";
import { registerAction } from "../actions";
export const metadata = { title: "Create account" };
export default async function Page() {
  if (await currentUser()) redirect("/");
  return <AuthPage title="Create your account" intro="One account for all your orders." footer={<>Already registered? <Link className="link" href="/login">Sign in</Link></>}>
    <ActionForm action={registerAction} submit="Create account" fields={[
      { name: "name", label: "Full name", autoComplete: "name" },
      { name: "mobile", label: "Mobile number", type: "tel", autoComplete: "tel", inputMode: "tel" },
      { name: "email", label: "Email", type: "email", autoComplete: "email" },
      { name: "shop_name", label: "Shop name", autoComplete: "organization", optional: true },
      { name: "password", label: "Password", type: "password", autoComplete: "new-password", hint: PASSWORD_HINT },
      { name: "confirm", label: "Confirm password", type: "password", autoComplete: "new-password" },
      { name: "terms", type: "checkbox", label: <>I agree to the <Link className="link" href="/terms" target="_blank">terms</Link>, <Link className="link" href="/privacy" target="_blank">privacy</Link> and <Link className="link" href="/refunds" target="_blank">refund</Link> policies.</> }]} />
  </AuthPage>;
}
