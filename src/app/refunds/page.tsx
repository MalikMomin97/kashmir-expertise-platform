import { Policy } from "@/components/policy";
export const metadata = { title: "Refunds" };
export default function Page() {
  return <Policy title="Refund policy" sections={[
    ["Before work starts", ["You can cancel in the order page. The full amount goes back to your wallet at once."]],
    ["After work starts", ["Please message us on the order. We look at the work and materials already used and tell you the refund."]],
    ["If something is wrong", ["Message us on the order or open a support ticket with a photo. If the mistake is ours, we will correct it or refund you."]],
    ["Unused wallet money", ["Ask through a support ticket. We return unused money you added to the original payment method."]],
    ["Failed payments", ["If money left your bank but is not in your wallet, it is normally added once the payment service confirms it. If it is not there the next day, open a ticket."]]]} />;
}
