import type { Q } from "./db.ts";
import { log } from "./events.ts";
import { tellPerson } from "./notices.ts";

/** Work that is not finished. `o` is the orders table. */
export const OPEN = "o.status not in ('draft','completed','cancelled')";
/** Only one sharing-out at a time, so two orders arriving together do not both go to the same person. */
export const lockSharing = (q: Q) => q.query("select pg_advisory_xact_lock(72101)");

/** Gives every open order that has nobody to the staff member with the least open work. People who have not confirmed their email cannot sign in, so they get none. Ties go to whoever got fewer orders in the last 30 days. */
export async function shareOut(q: Q) {
  await lockSharing(q);
  const staff = await q.query<{ id: string; name: string; open: number; recent: number }>(`select u.id, u.name, count(o.id) filter (where ${OPEN})::int open,
    count(o.id) filter (where o.submitted_at > now() - interval '30 days')::int recent from users u left join orders o on o.assigned_to=u.id
    where u.role='staff' and u.status='active' and u.email_verified_at is not null and u.permissions ? 'orders' group by u.id order by u.name, u.id`);
  if (!staff.length) return;
  // One being changed by someone else right now is left for the next time.
  for (const o of await q.query<{ id: string; number: number; service_name: string }>(`select id, number, service_name from orders o where assigned_to is null and ${OPEN} order by submitted_at, number for update skip locked`)) {
    const p = staff.reduce((a, b) => b.open < a.open || (b.open === a.open && b.recent < a.recent) ? b : a);
    await q.query("update orders set assigned_to=$2 where id=$1", [o.id, p.id]);
    await log(q, null, "Shared out order", `KE-${o.number}`, `To: ${p.name}`);
    await tellPerson(q, p.id, o, `New order for you: KE-${o.number}`, o.service_name);
    p.open++; p.recent++;
  }
}
