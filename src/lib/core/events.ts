import type { Db, Q } from "./db.ts";

export const addEvent = (q: Q, orderId: string, status: string, by: string | null, note = "") =>
  q.query("insert into order_events(order_id,status,note,created_by) values ($1,$2,$3,$4)", [orderId, status, note, by]);
export const log = (q: Q, by: string | null, action: string, record: string, detail = "") =>
  q.query("insert into activity_log(user_id,action,record,detail) values ($1,$2,$3,$4)", [by, action, record, detail]);

/** Written in the same transaction as the event. The key makes a second email for one event impossible. */
export const queueEmail = (q: Q, key: string, userId: string, subject: string, body: string) =>
  q.query(`insert into emails(key,recipient,subject,body) select $1, email, $3, 'Hello ' || name || E',\\n\\n' || $4 || E'\\n\\nKashmir Expertise'
    from users where id=$2::uuid and status='active' on conflict (key) do nothing`, [key, userId, subject, body]);

export type Send = (to: string, subject: string, body: string) => Promise<unknown>;
/** Each email is claimed before sending. One stuck in "sending" is left alone, since it may have gone out. */
export async function sendQueued(db: Db, send: Send) {
  for (let n = 0; n < 50; n++) {
    const [m] = await db.query(`update emails set status='sending', attempts=attempts+1 where key=(select key from emails
      where status='waiting' or (status='failed' and attempts<5) order by attempts, created_at limit 1 for update skip locked) returning *`);
    if (!m) return;
    try {
      await send(m.recipient, m.subject, m.body);
      await db.query("update emails set status='sent', sent_at=now() where key=$1", [m.key]);
    } catch (e) {
      console.error("Email failed", m.key, e);
      await db.query("update emails set status='failed' where key=$1", [m.key]);
      return; // the mail server is probably down; the next run tries again
    }
  }
}
const base = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const orderLink = (id: string) => `${base()}/orders/${id}`;
export type LogRow = { id: string; action: string; record: string; detail: string; created_at: Date; name: string | null };
export async function activity(db: Db, page = 1, size = 50) {
  page = Math.max(1, Math.min(10000, Math.floor(page || 1)));
  const rows = await db.query<LogRow>(`select a.id::text id,a.action,a.record,a.detail,a.created_at,u.name from activity_log a left join users u on u.id=a.user_id order by a.id desc limit ${size} offset ${(page - 1) * size}`);
  const [c] = await db.query("select count(*)::int n from activity_log");
  return { rows, page, pages: Math.max(1, Math.ceil(c.n / size)) };
}
