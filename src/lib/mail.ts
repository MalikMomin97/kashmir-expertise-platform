import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "./core/data-dir";
import nodemailer from "nodemailer";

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
