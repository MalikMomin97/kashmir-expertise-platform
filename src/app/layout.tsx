import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, DM_Sans } from "next/font/google";
import "./globals.css";
const head = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--font-head", display: "swap" });
const body = DM_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });
export const metadata: Metadata = { title: { default: "Kashmir Expertise", template: "%s · Kashmir Expertise" }, robots: { index: false } };
export const viewport: Viewport = { themeColor: "#0f1626", viewportFit: "cover" };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${head.variable} ${body.variable}`}><body>{children}</body></html>;
}
