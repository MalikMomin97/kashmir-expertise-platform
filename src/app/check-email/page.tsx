import Link from "next/link";
import { AuthPage } from "@/components/auth-page";
export const metadata = { title: "Check your email" };
export default function Page() {
  return <AuthPage title="Check your email" intro="We have sent you a link to set your password. It works for one day. After that, sign in with your email and the password you chose." footer={<Link className="link" href="/login">Back to sign in</Link>}>
    <p className="text-mute">Not there? Look in your spam folder. Still nothing after a few minutes? <Link className="link" href="/forgot-password">Send a new link</Link></p>
  </AuthPage>;
}
