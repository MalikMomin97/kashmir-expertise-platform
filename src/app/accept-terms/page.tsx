import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/auth-page";
import { currentUser } from "@/lib/server";
import { acceptTermsAction, logoutAction } from "../actions";
export const metadata = { title: "Our terms" };
export default async function Page() {
  if (!(await currentUser())) redirect("/login");
  return <AuthPage title="Please check our terms" intro="They are new or have changed since you last agreed." footer={<form action={logoutAction}><button className="link">Sign out</button></form>}>
    <p className="mb-5 flex gap-4"><Link className="link" href="/terms" target="_blank">Terms</Link><Link className="link" href="/privacy" target="_blank">Privacy</Link><Link className="link" href="/refunds" target="_blank">Refunds</Link></p>
    <form action={acceptTermsAction}><button className="btn">I agree</button></form></AuthPage>;
}
