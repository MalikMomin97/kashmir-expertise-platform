import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "./core/data-dir";
import nodemailer from "nodemailer";

/** Email is used for two things only: confirming a new customer or staff account, and resetting a password. */
/** New customers and staff must confirm their email only once the shop can actually send email. */
export const confirmsEmail = () => !!process.env.SMTP_URL || process.env.CONFIRM_EMAIL === "1";
export async function sendMail(to: string, subject: string, text: string) {
  if (process.env.SMTP_URL) {
    await nodemailer.createTransport(process.env.SMTP_URL).sendMail({ from: process.env.MAIL_FROM, to, subject, text });
    return;
  }
  if (process.env.VERCEL) throw new Error("SMTP_URL is required when hosted.");
  const dir = dataDir("mail");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${Date.now()}.txt`), `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
}
