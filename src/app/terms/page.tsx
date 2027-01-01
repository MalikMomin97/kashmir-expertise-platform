import { Policy } from "@/components/policy";
export const metadata = { title: "Terms" };
export default function Page() {
  return <Policy title="Terms of use" sections={[
    ["Your account", ["Give correct details and keep your password private. You are responsible for what is ordered from your account.", "We may block an account that is used unlawfully or to harm others."]],
    ["Orders", ["You pay a fixed price after you place the order, and a quoted price after you accept the quote. Work starts when we have received the payment.", "When we send a design, please check spelling, numbers and colours. Work follows the version you approve.", "Dates shown are estimates."]],
    ["What you send us", ["Only send files you have the right to use, and other people's details only with their permission.", "We do not make copies of identity documents, currency or anything unlawful."]],
    ["Payment", ["You pay each order by UPI with our scanner. Pay the exact amount shown and send us the payment screenshot. We check every payment ourselves, so confirming it can take some time."]],
    ["Government services", ["We help prepare and submit applications. The authority decides the result. You complete any OTP or identity check yourself, and we never ask for an OTP."]],
    ["Contact", ["Kashmir Expertise, near IC Advertisers, Palpora Sonwar, Srinagar 190001. kashmirexpertise@gmail.com"]]]} />;
}
