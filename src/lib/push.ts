import "server-only";
import { generateVAPIDKeys, sendNotification, WebPushError } from "web-push";
import type { Push } from "./core/notices";
import { getDb } from "./server";

/** Made once and kept in the database, so there is nothing to set up. */
export async function pushKeys(): Promise<{ public_key: string; private_key: string }> {
  const db = await getDb(), find = async () => (await db.query("select public_key, private_key from push_keys"))[0];
  const have = await find();
  if (have) return have as { public_key: string; private_key: string };
  const k = generateVAPIDKeys();
  await db.query("insert into push_keys(public_key,private_key) values ($1,$2) on conflict do nothing", [k.publicKey, k.privateKey]);
  return (await find()) as { public_key: string; private_key: string };
}
export const push: Push = async (d, n) => {
  const k = await pushKeys(), url = process.env.APP_URL ?? "";
  try {
    await sendNotification(d, JSON.stringify(n), { TTL: 14400, urgency: "high", timeout: 8000, vapidDetails: { subject: url.startsWith("https://") ? url : "mailto:shop@example.com", publicKey: k.public_key, privateKey: k.private_key } });
    return true;
  } catch (e) {
    if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) return false;
    throw e;
  }
};
