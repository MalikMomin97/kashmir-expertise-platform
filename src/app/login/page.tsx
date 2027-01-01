import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/auth-page";
import { ActionForm } from "@/components/form";
import { currentUser } from "@/lib/server";
import { loginAction } from "../actions";
export const metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ reset?: string; ready?: string; confirmed?: string }> }) {
  if (await currentUser()) redirect("/");
  const { reset, ready, confirmed } = await searchParams;
  return <AuthPage title="Sign in" intro={reset ? "Your password has been changed. Sign in with the new one." : ready ? "Your password is saved. Sign in with your email and this password." : confirmed ? "Your email is confirmed. Sign in with your password." : "Order printing, design, cards and gifts."}
    footer={<>New here? <Link className="link" href="/register">Create an account</Link></>}>
    <ActionForm action={loginAction} submit="Sign in" fields={[
      { name: "email", label: "Email", type: "email", autoComplete: "email" },
      { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]} />
    <p className="mt-4"><Link className="link" href="/forgot-password">Forgot password?</Link></p>
  </AuthPage>;
}
