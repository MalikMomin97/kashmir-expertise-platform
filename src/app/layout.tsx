import type { Metadata, Viewport } from "next";
import { DM_Sans, Inconsolata } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";
const mono = Inconsolata({ subsets: ["latin"], variable: "--font-mono", display: "swap" });
const body = DM_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });
export const metadata: Metadata = { title: { default: "Kashmir Expertise", template: "%s · Kashmir Expertise" }, robots: { index: false } };
export const viewport: Viewport = { themeColor: "#0b132b", viewportFit: "cover" };
export default async function Root({ children }: { children: React.ReactNode }) {
  await connection(); // every page is made per visit, so its scripts carry the one-time code the security header in proxy.ts asks for
  return <html lang="en" className={`${mono.variable} ${body.variable}`}><body>{children}</body></html>;
}
