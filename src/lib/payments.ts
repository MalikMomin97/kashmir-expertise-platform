import "server-only";
import { razorpay } from "./core/gateway";
/** Test top-ups create money from nothing, so an online database needs an explicit TEST_PAYMENTS=on. Real keys always win. */
export function paymentMode(): "razorpay" | "test" | "off" {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) return "razorpay";
  return process.env.TEST_PAYMENTS === "on" || (!process.env.DATABASE_URL && !process.env.VERCEL) ? "test" : "off";
}
export const gateway = () => razorpay(process.env.RAZORPAY_KEY_ID!, process.env.RAZORPAY_KEY_SECRET!);
