import type { Db } from "./db.ts";
/**
 * Deletes files past their date, uploads that were never used, and files in drafts untouched for 30 days.
 * The record stays, marked deleted, while an order or message still shows it.
 */
export async function purgeFiles(db: Db, remove: (path: string) => Promise<void>) {
  const rows = await db.query(`select id, path from files where status in ('ready','pending') and (delete_after < now()
    or (order_id is null and message_id is null and created_at < now() - interval '2 days')
    or exists (select 1 from orders o where o.id=files.order_id and o.status='draft' and o.updated_at < now() - interval '30 days')) limit 500`);
  let n = 0;
  for (const f of rows) try {
    await remove(f.path);
    const gone = await db.query("delete from files where id=$1 and order_id is null and message_id is null returning id", [f.id]);
    if (!gone.length) await db.query("update files set status='deleted' where id=$1", [f.id]);
    n++;
  } catch (e) { console.error("Could not delete file", f.id, e); }
  return n;
}
