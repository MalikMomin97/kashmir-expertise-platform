import type { Db, Q } from "./db.ts";

export const addEvent = (q: Q, orderId: string, status: string, by: string | null, note = "") =>
  q.query("insert into order_events(order_id,status,note,created_by) values ($1,$2,$3,$4)", [orderId, status, note, by]);
export const log = (q: Q, by: string | null, action: string, record: string, detail = "") =>
  q.query("insert into activity_log(user_id,action,record,detail) values ($1,$2,$3,$4)", [by, action, record, detail]);

export type LogRow = { id: string; action: string; record: string; detail: string; created_at: Date; name: string | null };
export async function activity(db: Db, page = 1, size = 50) {
  page = Math.max(1, Math.min(10000, Math.floor(page || 1)));
  const rows = await db.query<LogRow>(`select a.id::text id,a.action,a.record,a.detail,a.created_at,u.name from activity_log a left join users u on u.id=a.user_id order by a.id desc limit ${size} offset ${(page - 1) * size}`);
  const [c] = await db.query("select count(*)::int n from activity_log");
  return { rows, page, pages: Math.max(1, Math.ceil(c.n / size)) };
}
