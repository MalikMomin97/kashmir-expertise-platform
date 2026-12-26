import { json, type Db, type Q } from "./db.ts";
import type { User } from "./types.ts";
import type { Stored } from "./files.ts";
import { can } from "./staff.ts";

/** Attaches the uploader's own finished files. False when any is missing, someone else's, or already used. */
export async function attach(q: Q, uploader: string, ids: string[], to: { orderId?: string; messageId?: string; kind: "design" | "result" | "message" }) {
  if (!ids.length) return true;
  const done = await q.query(`update files set order_id=$3, message_id=$4, kind=$5 where user_id=$1 and status='ready' and order_id is null and message_id is null
    and id in (select value::uuid from jsonb_array_elements_text($2::text::jsonb)) returning id`, [uploader, json(ids), to.orderId ?? null, to.messageId ?? null, to.kind]);
  return done.length === new Set(ids).size;
}
/** The one place that decides who may open a file. */
export async function readableFile(db: Db, u: User, id: string): Promise<Stored | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [f] = await db.query(`select f.*, o.user_id order_owner, o.status order_status, t.user_id ticket_owner, coalesce(m.internal,false) internal
    from files f left join messages m on m.id=f.message_id left join orders o on o.id=coalesce(f.order_id,m.order_id) left join tickets t on t.id=m.ticket_id
    where f.id=$1::uuid and f.status='ready'`, [id]);
  if (!f) return null;
  if (u.role === "customer") return !f.internal && (f.user_id === u.id || f.order_owner === u.id || f.ticket_owner === u.id) ? (f as Stored) : null;
  if (f.order_owner) return f.order_status !== "draft" && can(u, "orders") ? (f as Stored) : null;
  if (f.ticket_owner) return can(u, "support") ? (f as Stored) : null;
  return f.user_id === u.id ? (f as Stored) : null;
}
