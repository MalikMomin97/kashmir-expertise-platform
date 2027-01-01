import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "./core/data-dir";
import { mailHtml, mailText, type Email, type Sender } from "./core/email";
import nodemailer from "nodemailer";

/** Email is used for two things only: confirming a new customer or staff account, and resetting a password. */
/** New customers and staff must confirm their email only once the shop can actually send email. */
export const confirmsEmail = () => !!process.env.SMTP_URL || process.env.CONFIRM_EMAIL === "1";
export async function sendMail(to: string, m: Email, shop: Sender) {
  const subject = m.subject, text = mailText(m, shop), html = mailHtml(m, shop);
  if (process.env.SMTP_URL) {
    await nodemailer.createTransport(process.env.SMTP_URL).sendMail({ from: process.env.MAIL_FROM, to, subject, text, html });
    return;
  }
  if (process.env.VERCEL) throw new Error("SMTP_URL is required when hosted.");
  const dir = dataDir("mail");
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${Date.now()}`);
  await writeFile(`${file}.txt`, `To: ${to}\nSubject: ${subject}\n\n${text}`);
  await writeFile(`${file}.html`, html);
}
