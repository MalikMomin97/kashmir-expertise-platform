import "server-only";
import { dropUnconfirmed } from "./core/auth";
import { purgeFiles } from "./core/daily";
import { clearOldNotices } from "./core/notices";
import { getDb } from "./server";
import { remove } from "./storage";

/** Safe to run more than once a day. One part failing does not stop the others. */
export async function runDaily() {
  const db = await getDb(), errors: string[] = [];
  const part = async (name: string, fn: () => Promise<unknown>) => { try { return await fn(); } catch (e) { console.error(name, e); errors.push(`${name} failed.`); } };
  const files = Number(await part("Deleting old files", () => purgeFiles(db, remove)) ?? 0);
  await part("Clearing old notifications", () => clearOldNotices(db));
  await part("Removing unconfirmed accounts", () => dropUnconfirmed(db));
  return { files, errors };
}
