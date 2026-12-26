import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: { default: "Kashmir Expertise", template: "%s · Kashmir Expertise" }, robots: { index: false } };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
