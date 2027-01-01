import { z } from "zod";
import { json, type Db, type Q } from "./db.ts";
import { sha } from "./auth.ts";

export type Notice = { id: string; title: string; body: string; link: string; read_at: Date | null; created_at: Date };
const add = (q: Q, who: string, param: string | null, n: { title: string; body: string; link: string }) =>
  q.query(`insert into notices(user_id,title,body,link) select id,$2,$3,$4 from users where role<>'customer' and status='active' and email_verified_at is not null and ${who}`, [param, n.title, n.body.slice(0, 200), n.link]);
type OrderRef = { id: string; number: number; assigned_to?: string | null };
const about = (o: OrderRef, title: string, body: string) => ({ title, body, link: `/admin/orders/${o.id}` });

/** Written in the same transaction as the change, so there is never a notice for something that did not happen. */
export const tellPerson = (q: Q, userId: string, o: OrderRef, title: string, body = "") => add(q, "id=$1::uuid", userId, about(o, title, body));
export const tellOwners = (q: Q, o: OrderRef, title: string, body = "") => add(q, "role='owner' and $1::text is null", null, about(o, title, body));
/** The owner and everyone who answers support tickets. */
export const tellSupport = (q: Q, ticketId: string, title: string, body: string) => add(q, "(role='owner' or permissions ? 'support') and $1::text is null", null, { title, body, link: `/admin/support/${ticketId}` });
/** The person doing the order, or the owner when nobody is. */
export async function tellWorker(q: Q, o: OrderRef, title: string, body = "") {
  const [w] = await q.query("select id from users where id=$1 and status='active'", [o.assigned_to ?? null]);
  await (w ? tellPerson(q, w.id, o, title, body) : tellOwners(q, o, title, body));
}

export async function listNotices(db: Db, userId: string) {
  const rows = await db.query<Notice>("select id::text id,title,body,link,read_at,created_at from notices where user_id=$1 order by notices.id desc limit 20", [userId]);
  const [c] = await db.query("select count(*)::int n from notices where user_id=$1 and read_at is null", [userId]);
  return { rows, unread: c.n as number };
}
/** One notice, or all of them up to the newest one the person has seen. */
export const readNotices = (db: Db, userId: string, id: string, all: boolean) =>
  db.query(`update notices set read_at=now() where user_id=$1 and read_at is null and id${all ? "<=" : "="}$2::text::bigint`, [userId, id]);

/** Alerts may only be sent to the browser makers' own services, never to an address someone made up. */
const HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*(push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com))$/;
export const deviceSchema = z.object({
  endpoint: z.url().max(1000).refine((s) => { if (!URL.canParse(s)) return false; const u = new URL(s); return u.protocol === "https:" && !u.port && !u.username && HOSTS.test(u.hostname); }),
  keys: z.object({ p256dh: z.string().regex(/^[\w-]{80,100}=*$/), auth: z.string().regex(/^[\w-]{16,40}=*$/) }),
});
export type Device = z.infer<typeof deviceSchema>;
export const saveDevice = (db: Db, userId: string, token: string, d: Device) =>
  db.query(`insert into push_devices(endpoint,session_hash,user_id,keys) values ($1,$2,$3,$4::text::jsonb)
    on conflict (endpoint) do update set session_hash=excluded.session_hash, user_id=excluded.user_id, keys=excluded.keys`, [d.endpoint, sha(token), userId, json(d.keys)]);
export const dropDevice = (db: Db, userId: string, endpoint: string) => db.query("delete from push_devices where endpoint=$1 and user_id=$2", [endpoint, userId]);

/** Resolves to false when the browser says this computer is gone. */
export type Push = (d: Device, n: { id: string; title: string; body: string; link: string }) => Promise<boolean>;
/** Each notice is claimed before it is sent, so nobody is alerted twice. The bell still shows any that fail. */
export async function sendPushes(db: Db, push: Push) {
  const list = await db.query<Notice & { user_id: string }>(`update notices set pushed=true where id in (select id from notices where not pushed order by id limit 100 for update skip locked)
    returning id::text id, user_id, title, body, link, created_at`);
  const fresh = list.filter((n) => Date.now() - +new Date(n.created_at) < 3_600_000);
  if (!fresh.length) return;
  const devices = await db.query<Device & { user_id: string }>("select d.endpoint,d.keys,d.user_id from push_devices d join sessions s on s.token_hash=d.session_hash join users u on u.id=d.user_id where s.expires_at>now() and u.status='active'");
  await Promise.all(fresh.flatMap((n) => devices.filter((d) => d.user_id === n.user_id).map(async (d) => {
    try { if (!(await push(d, { id: n.id, title: n.title, body: n.body, link: n.link }))) await db.query("delete from push_devices where endpoint=$1", [d.endpoint]); }
    catch (e) { console.error("Alert failed", e instanceof Error ? e.message : e); }
  })));
}
