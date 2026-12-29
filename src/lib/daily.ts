import "server-only";
import { dropUnconfirmed } from "./core/auth";
import { purgeFiles } from "./core/daily";
import { sendQueued } from "./core/events";
import { checkDay } from "./core/gateway";
import { indiaDate } from "./format";
import { sendMail } from "./mail";
import { gateway, paymentMode } from "./payments";
import { getDb } from "./server";
import { remove } from "./storage";

/** Safe to run more than once a day. One part failing does not stop the others. */
export async function runDaily() {
  const db = await getDb(), errors: string[] = [], day = paymentMode() === "razorpay" ? indiaDate(-1) : null;
  const part = async (name: string, fn: () => Promise<unknown>) => { try { return await fn(); } catch (e) { console.error(name, e); errors.push(`${name} failed.`); } };
  const files = Number(await part("Deleting old files", () => purgeFiles(db, remove)) ?? 0);
  if (day) await part("Checking payments", () => checkDay(db, gateway(), day));
  await part("Sending emails", () => sendQueued(db, sendMail));
  await part("Clearing old records", () => db.query("delete from emails where status='sent' and sent_at < now() - interval '90 days'"));
  await part("Clearing old notifications", () => db.query("delete from notices where created_at < now() - interval '90 days'"));
  await part("Removing unconfirmed accounts", () => dropUnconfirmed(db));
  return { files, day, errors };
}
