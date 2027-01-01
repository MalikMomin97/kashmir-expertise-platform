import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "./core/data-dir";
import { mailHtml, mailText, sentFor, type Email, type Sender } from "./core/email";
import nodemailer from "nodemailer";

/** Email is used for confirming a new account, setting a password, and telling the shop that a customer has paid. */
export async function sendMail(to: string, m: Email, shop: Sender, customer?: { name: string; email: string }) {
  const own = process.env.MAIL_FROM ?? shop.email, from = customer ? sentFor(own, customer.name, shop.businessName) : own, replyTo = customer && { name: customer.name, address: customer.email };
  const subject = m.subject, text = mailText(m, shop), html = mailHtml(m, shop);
  if (process.env.SMTP_URL) {
    await nodemailer.createTransport(process.env.SMTP_URL).sendMail({ from, to, replyTo, subject, text, html });
    return;
  }
  if (process.env.VERCEL) throw new Error("SMTP_URL is required when hosted.");
  const dir = dataDir("mail");
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${Date.now()}`);
  await writeFile(`${file}.txt`, `To: ${to}\n${customer ? `From: ${customer.name} via ${shop.businessName}\nReply-To: ${customer.email}\n` : ""}Subject: ${subject}\n\n${text}`);
  await writeFile(`${file}.html`, html);
}
