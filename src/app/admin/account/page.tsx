import { enableTotpAction, passwordAction, totpSetup } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { PASSWORD_FIELDS } from "@/components/password-fields";
import { Head, one, type SP } from "@/components/ui";
import { requireStaff } from "@/lib/server";
export const metadata = { title: "Account" };
export default async function Page({ searchParams }: SP) {
  const u = await requireStaff(undefined, true), t = u.two_step ? null : await totpSetup();
  return <><Head title="Account" />{one((await searchParams).setup) && !u.two_step && <p role="alert" className="mb-5 rounded-lg bg-amber-50 p-3 text-saffron">Turn on two-step login to continue.</p>}
    <div className="grid items-start gap-5 lg:grid-cols-2"><section className="card"><h2>Two-step login</h2>{t ? <><p className="my-3 text-mute">Scan this with an authenticator app such as Google Authenticator, then enter the code it shows.</p>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={t.qr} alt="QR code for your authenticator app" width={220} height={220} />
      <p className="my-3 break-all text-sm">Cannot scan? Type this key: <span className="font-medium">{t.secret}</span></p><ActionForm prefix="totp-" action={enableTotpAction} submit="Turn on" fields={[{ name: "code", label: "6-digit code", inputMode: "numeric", autoComplete: "one-time-code" }]} /></> : <p className="mt-2">On. You need a code from your phone each time you sign in.</p>}</section>
    <section className="card"><h2>Change password</h2><p className="mb-4 text-mute">Signed in as {u.email}. This signs out your other devices.</p><ActionForm action={passwordAction} submit="Change password" fields={PASSWORD_FIELDS} /></section></div></>;
}
