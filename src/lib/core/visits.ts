import { z } from "zod";
import { json, type Db } from "./db.ts";
import { fail, type Result } from "./auth.ts";
import { log, queueEmail } from "./events.ts";

export type VisitService = { id: string; name: string; description: string; documents: string[]; approval_ref: string; active: boolean };
export type Slot = { id: string; starts_at: Date; capacity: number; open: boolean; booked: number };
export type Booking = { id: string; number: number; user_id: string; status: "booked" | "attended" | "missed" | "cancelled"; cancel_reason: string; service: string; documents: string[]; starts_at: Date; customer: string; customer_mobile: string };
const isId = (s: string) => z.uuid().safeParse(s).success;
export const listVisitServices = (db: Db, activeOnly: boolean) => db.query<VisitService>("select * from visit_services where active or not $1::boolean order by sort, name", [activeOnly]);

export async function saveVisitService(db: Db, by: string, id: string, raw: { description: string; documents: string; approval: string; active: boolean }): Promise<Result> {
  const docs = raw.documents.split("\n").map((x) => x.trim()).filter(Boolean), approval = raw.approval.trim();
  if (docs.length > 20 || docs.some((d) => d.length > 200)) return fail("documents", "Use up to 20 short lines.");
  if (raw.active && approval.length < 5) return fail("approval", "Record who approved this, the reference and the date before switching it on.");
  if (!isId(id)) return fail("form", "This service could not be found.");
  return db.tx(async (q) => {
    const [s] = await q.query("update visit_services set description=$2, documents=$3::text::jsonb, approval_ref=$4, active=$5 where id=$1 returning name", [id, raw.description.trim().slice(0, 500), json(docs), approval.slice(0, 500), raw.active]);
    if (!s) return fail("form", "This service could not be found.");
    await log(q, by, "Changed visit service", s.name, `${raw.active ? "On" : "Off"}. Approval: ${approval || "none"}`);
    return { ok: true as const };
  });
}
export async function addSlots(db: Db, by: string, raw: { date: string; from: string; to: string; minutes: number; capacity: number }): Promise<Result<{ added: number }>> {
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!z.iso.date().safeParse(raw.date).success) return fail("date", "Choose a date.");
  if (!time.test(raw.from) || !time.test(raw.to) || raw.to <= raw.from) return fail("to", "Choose an end time after the start time.");
  if (!Number.isInteger(raw.minutes) || raw.minutes < 5 || raw.minutes > 240) return fail("minutes", "Use 5 to 240 minutes.");
  if (!Number.isInteger(raw.capacity) || raw.capacity < 1 || raw.capacity > 50) return fail("capacity", "Use 1 to 50 people.");
  const start = Date.parse(`${raw.date}T${raw.from}:00+05:30`), end = Date.parse(`${raw.date}T${raw.to}:00+05:30`), step = raw.minutes * 60000, times: string[] = [];
  for (let t = start; t + step <= end; t += step) if (t > Date.now()) times.push(new Date(t).toISOString());
  if (!times.length) return fail("date", "Those times have already passed or are too short.");
  const r = await db.query("insert into visit_slots(starts_at,capacity) select value::timestamptz, $2::int from jsonb_array_elements_text($1::text::jsonb) on conflict (starts_at) do nothing returning id", [json(times), raw.capacity]);
  await log(db, by, "Added visit slots", raw.date, `${r.length} slots`);
  return { ok: true, added: r.length };
}
export const listSlots = (db: Db, openOnly: boolean) => db.query<Slot>(`select * from (select s.*, (select count(*)::int from bookings b where b.slot_id=s.id and b.status='booked') booked from visit_slots s where starts_at>now()) x
  where not $1::boolean or (open and booked<capacity) order by starts_at limit 300`, [openOnly]);
export async function changeSlot(db: Db, id: string, open: boolean, capacity: number): Promise<Result> {
  if (!isId(id) || !Number.isInteger(capacity) || capacity < 1 || capacity > 50) return fail("form", "Use 1 to 50 people.");
  await db.query("update visit_slots set open=$2, capacity=$3::int where id=$1", [id, open, capacity]);
  return { ok: true };
}
/** Locking the slot means two people cannot take the last place. */
export async function book(db: Db, userId: string, serviceId: string, slotId: string): Promise<Result<{ number: number }>> {
  if (!isId(serviceId)) return fail("service", "Choose a service.");
  if (!isId(slotId)) return fail("slot", "Choose a time.");
  return db.tx(async (q) => {
    const [v] = await q.query("select id from visit_services where id=$1 and active for share", [serviceId]);
    if (!v) return fail("service", "This service is not available right now.");
    const [s] = await q.query("select *, starts_at>now() future from visit_slots where id=$1 for update", [slotId]);
    const [c] = await q.query("select count(*)::int n, count(*) filter (where user_id=$2)::int mine from bookings where slot_id=$1 and status='booked'", [slotId, userId]);
    if (c.mine) return fail("slot", "You already have a booking at this time.");
    if (!s?.open || !s.future || c.n >= s.capacity) return fail("slot", "That time has just been taken. Please choose another.");
    const [a] = await q.query("select count(*)::int n from bookings b join visit_slots s on s.id=b.slot_id where b.user_id=$1 and b.status='booked' and s.starts_at>now()", [userId]);
    if (a.n >= 5) return fail("form", "You can have up to 5 upcoming visits.");
    const [b] = await q.query("insert into bookings(user_id,visit_service_id,slot_id) values ($1,$2,$3) returning number", [userId, serviceId, slotId]);
    return { ok: true as const, number: b.number as number };
  });
}
export const listBookings = (db: Db, userId: string | null) => db.query<Booking>(`select b.id,b.number,b.user_id,b.status,b.cancel_reason,v.name service,v.documents,s.starts_at,u.name customer,u.mobile customer_mobile
  from bookings b join visit_services v on v.id=b.visit_service_id join visit_slots s on s.id=b.slot_id join users u on u.id=b.user_id
  where ($1::uuid is null and s.starts_at > now() - interval '2 days') or b.user_id=$1::uuid order by (b.status='booked') desc, s.starts_at limit 200`, [userId]);
export async function setBooking(db: Db, u: { id: string; shop: boolean }, id: string, status: string, reason = ""): Promise<Result> {
  if (!isId(id) || !(u.shop ? ["attended", "missed", "cancelled"] : ["cancelled"]).includes(status)) return fail("form", "This visit could not be changed.");
  return db.tx(async (q) => {
    const [b] = await q.query(`update bookings b set status=$2, cancel_reason=$3 from visit_slots s where s.id=b.slot_id and b.id=$1 and b.status='booked'
      and ($4::uuid is null or (b.user_id=$4::uuid and s.starts_at>now())) returning b.number, b.user_id, to_char(s.starts_at at time zone 'Asia/Kolkata','DD Mon YYYY, HH12:MI am') at`, [id, status, reason.trim().slice(0, 300), u.shop ? null : u.id]);
    if (!b) return fail("form", "This visit can no longer be changed.");
    if (u.shop && status === "cancelled") await queueEmail(q, `visit-cancelled:${id}`, b.user_id, `Your visit V-${b.number} is cancelled`, `We had to cancel your visit on ${b.at}.${reason.trim() ? ` Reason: ${reason.trim()}` : ""}\nPlease book another time.`);
    return { ok: true as const };
  });
}
