import { Policy } from "@/components/policy";
export const metadata = { title: "Refunds" };
export default function Page() {
  return <Policy title="Refund policy" sections={[
    ["Before work starts", ["You can cancel in the order page. If you have paid, we return the full amount to you by UPI."]],
    ["After work starts", ["Please message us on the order. We look at the work and materials already used and tell you the refund, which we send by UPI."]],
    ["If something is wrong", ["Message us on the order or open a support ticket with a photo. If the mistake is ours, we will correct it or refund you."]],
    ["Failed payments", ["If money left your bank but your order still shows as not paid, send us the payment screenshot on WhatsApp. Please do not pay again before we reply."]]]} />;
}
