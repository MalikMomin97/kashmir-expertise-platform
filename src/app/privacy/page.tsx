import { Policy } from "@/components/policy";
import { getSettings } from "@/lib/core/settings";
import { getDb } from "@/lib/server";
export const metadata = { title: "Privacy" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const s = await getSettings(await getDb());
  return <Policy title="Privacy policy" sections={[
    ["What we keep", ["Your name, mobile number, email and shop name; your orders, messages, files, visits and wallet entries; and a record of sign-in attempts to protect accounts.", "We do not store card, bank or UPI details. The payment service handles those."]],
    ["Why", ["To carry out your orders, answer you, prevent misuse, and keep the accounts the law requires."]],
    ["Who sees it", ["Only our staff who need it, the companies that host the platform, send its emails and process payments, and, for a government application you ask for, the authorised agency.", "We do not sell your details."]],
    ["How long", [`Order files are deleted about ${s.keepFilesDays} days after the order is finished, and identity documents after about ${s.keepIdentityDays} days. Order and payment records are kept for as long as tax law requires.`]],
    ["Your choices", ["You can correct your profile yourself. To see, correct or delete other details, or to withdraw consent, open a support ticket or write to us."]],
    ["Contact", [`${s.businessName}, ${s.address}. ${s.email}`]]]} />;
}
