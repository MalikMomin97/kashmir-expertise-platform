import { Policy } from "@/components/policy";
export const metadata = { title: "Terms" };
export default function Page() {
  return <Policy title="Terms of use" sections={[
    ["Your account", ["Give correct details and keep your password private. You are responsible for what is ordered from your account.", "We may block an account that is used unlawfully or to harm others."]],
    ["Orders", ["A fixed price is charged when you submit an order. A quoted price is charged only when you accept the quote.", "When we send a design, please check spelling, numbers and colours. Work follows the version you approve.", "Dates shown are estimates."]],
    ["What you send us", ["Only send files you have the right to use, and other people's details only with their permission.", "We do not make copies of identity documents, currency or anything unlawful."]],
    ["Wallet", ["Wallet money can be used only for services on this platform. It earns no interest and cannot be sent to other people."]],
    ["Government services", ["We help prepare and submit applications. The authority decides the result. You complete any OTP or identity check yourself, and we never ask for an OTP."]],
    ["Contact", ["Kashmir Expertise, near IC Advertisers, Palpora Sonwar, Srinagar 190001. kashmirexpertise@gmail.com"]]]} />;
}
