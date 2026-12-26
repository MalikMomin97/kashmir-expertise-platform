import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/auth-page";
import { ActionForm } from "@/components/form";
import { currentUser, sessionToken } from "@/lib/server";
import { verifyAction } from "../../actions";
export const metadata = { title: "Enter your code" };
export default async function Page() {
  if (await currentUser()) redirect("/");
  if (!(await sessionToken())) redirect("/login");
  return <AuthPage title="Enter your code" intro="Open your authenticator app and type the 6-digit code." footer={<Link className="link" href="/login">Start again</Link>}>
    <ActionForm action={verifyAction} submit="Continue" fields={[{ name: "code", label: "Code", autoComplete: "one-time-code", inputMode: "numeric" }]} /></AuthPage>;
}
