import type { Db } from "./db.ts";
/** Deletes files past their date, and uploads that were never used. The record stays, marked deleted. */
export async function purgeFiles(db: Db, remove: (path: string) => Promise<void>) {
  const rows = await db.query(`select id, path from files where status in ('ready','pending') and (delete_after < now()
    or (order_id is null and message_id is null and created_at < now() - interval '2 days')) limit 500`);
  let n = 0;
  for (const f of rows) try {
    await remove(f.path);
    await db.query("update files set status='deleted' where id=$1", [f.id]);
    n++;
  } catch (e) { console.error("Could not delete file", f.id, e); }
  return n;
}
