import Link from "next/link";
import { AuthPage } from "@/components/auth-page";
export const metadata = { title: "Check your email" };
export default function Page() {
  return <AuthPage title="Check your email" intro="We have sent you a link. Open it within one hour to confirm your email, then you can sign in." footer={<Link className="link" href="/login">Back to sign in</Link>}>
    <p className="text-mute">Not there? Look in your spam folder. To get a new link, sign in with your email and password and we will send it again.</p>
  </AuthPage>;
}
