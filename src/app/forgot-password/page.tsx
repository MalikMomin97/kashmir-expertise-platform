import Link from "next/link";
import { AuthPage } from "@/components/auth-page";
import { ActionForm } from "@/components/form";
import { forgotAction } from "../actions";
export const metadata = { title: "Forgot password" };
export default function Page() {
  return <AuthPage title="Reset your password" intro="We will email you a link to choose a new one." footer={<Link className="link" href="/login">Back to sign in</Link>}>
    <ActionForm action={forgotAction} submit="Send reset link" fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }]} />
  </AuthPage>;
}
