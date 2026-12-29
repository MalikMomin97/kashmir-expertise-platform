import Link from "next/link";
import { AuthPage } from "@/components/auth-page";
import { ActionForm } from "@/components/form";
import { verifyEmailAction } from "../actions";
export const metadata = { title: "Confirm your email", referrer: "no-referrer" as const };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <AuthPage title="Confirm your email" intro="One more step: press the button to confirm this email is yours." footer={<Link className="link" href="/login">Back to sign in</Link>}>
    <ActionForm action={verifyEmailAction} submit="Confirm and sign in" hidden={{ token: typeof token === "string" ? token : "" }} fields={[]} />
  </AuthPage>;
}
