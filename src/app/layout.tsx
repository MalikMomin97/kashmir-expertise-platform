import type { Metadata, Viewport } from "next";
import { DM_Sans, Inconsolata } from "next/font/google";
import "./globals.css";
const mono = Inconsolata({ subsets: ["latin"], variable: "--font-mono", display: "swap" });
const body = DM_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });
export const metadata: Metadata = { title: { default: "Kashmir Expertise", template: "%s · Kashmir Expertise" }, robots: { index: false } };
export const viewport: Viewport = { themeColor: "#0b132b", viewportFit: "cover" };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${mono.variable} ${body.variable}`}><body>{children}</body></html>;
}
