import { z } from "zod";
import { json, type Db } from "./db.ts";
import { fail, type Result } from "./auth.ts";
import { priceOrder, rupees } from "./pricing.ts";
import { addEvent, log } from "./events.ts";
import { issueInvoice } from "./invoices.ts";
import { tellOwners } from "./notices.ts";
import { OPEN, shareOut } from "./share.ts";
import { expireQuotes } from "./quotes.ts";
import { balance, post } from "./wallet.ts";
import { STATUSES, type FileRow, type Order, type Service, type Status, type User } from "./types.ts";

export const MAX_FILES = 10;
const num = z.number().finite().nullable().catch(null);
export const orderSchema = z.object({
  id: z.uuid(), serviceId: z.uuid(), notes: z.string().trim().max(2000, "Keep notes under 2,000 characters."),
  input: z.object({ quantity: num, width: num, height: num, options: z.record(z.string().max(60), z.string().max(500)) }),
  fileIds: z.array(z.uuid()).max(MAX_FILES, `Attach up to ${MAX_FILES} files.`),
  expectedPaise: z.number().nullable(),
  docs: z.record(z.string().max(60), z.uuid()).default({}), consent: z.boolean().default(false),
});

export type SaveResult = Result<{ id: string; number: number }> | { ok: false; errors: Record<string, string>; shortPaise: number };
export async function saveOrder(db: Db, userId: string, raw: unknown, submit: boolean): Promise<SaveResult> {
  const p = orderSchema.safeParse(raw);
  if (!p.success) return fail("form", p.error.issues[0].message);
  const d = p.data;
  return db.tx(async (q) => {
    const [s] = await q.query<Service>("select * from services where id=$1 for share", [d.serviceId]);
    if (!s || !s.active) return fail("form", "This service is not available right now.");
    // Creating the row first and locking it makes a double click act on one order.
    const values = [d.id, userId, s.id, s.name];
    await q.query("insert into orders(id,user_id,service_id,service_name,input) values ($1,$2,$3,$4,'{}') on conflict (id) do nothing", values);
    const [o] = await q.query<Order>("select * from orders where id=$1 for update", [d.id]);
    if (o.user_id !== userId || o.service_id !== s.id) return fail("form", "This order could not be found.");
    if (o.status !== "draft") return submit ? { ok: true as const, id: o.id, number: o.number } : fail("form", "This order has already been submitted.");

    const known = Object.fromEntries(s.fields.map((f) => [f.key, d.input.options[f.key] ?? ""]));
    const input = { ...d.input, options: known };
    const priced = priceOrder(s, input);
    let problem: Record<string, string> | null = null;
    if (submit && Object.keys(priced.errors).length) problem = priced.errors;
    else if (submit && priced.paise !== d.expectedPaise) problem = { form: "The price of this service has just changed. Please check the new price and submit again." };

    const docs = s.documents.filter((x) => d.docs[x.key]).map((x) => [x.key, d.docs[x.key]] as const);
    if (submit && !problem) {
      const missing = s.documents.filter((x) => x.required && !d.docs[x.key]);
      if (missing.length) problem = Object.fromEntries(missing.map((x) => [`doc-${x.key}`, "Please add this document."]));
      else if (s.consent_text && !d.consent) problem = { consent: "Please confirm this to continue." };
    }
    const all = [...d.fileIds, ...docs.map((x) => x[1])];
    if (new Set(all).size !== all.length) problem ??= { form: "The same file was used twice." };
    const ids = json(all);
    const inList = "(select value::uuid from jsonb_array_elements_text($2::text::jsonb))";
    const owned = await q.query(`select id from files where user_id=$1 and status='ready' and kind='customer' and message_id is null and (order_id is null or order_id=$3) and id in ${inList}`, [userId, ids, o.id]);
    if (owned.length !== all.length) problem ??= { form: "One of the files did not finish uploading. Remove it and try again." };
    if (problem) {
      // A failed first save must not leave an empty draft behind.
      await q.query("delete from orders where id=$1 and input='{}'::jsonb", [o.id]);
      return { ok: false as const, errors: problem };
    }
    await q.query(`update files set order_id=null where order_id=$1 and id not in ${inList}`, [o.id, ids]);
    await q.query(`update files set order_id=$1, doc_key=null where id in ${inList}`, [o.id, ids]);
    for (const [key, id] of docs) await q.query("update files set doc_key=$2 where id=$1", [id, key]);
    const quote = s.pricing.mode === "quote";
    // The charge and the order commit together. Too little money leaves a draft and charges nothing.
    const paid = submit && !quote && (await post(q, userId, "charge", -priced.paise!, { orderId: o.id })) !== null;
    const status: Status = !submit ? "draft" : quote ? "quote_requested" : paid ? "received" : "draft";
    await q.query(`update orders set service_name=$2, input=$3::text::jsonb, summary=$4::text::jsonb, notes=$5, price_paise=$6::int, status=$7, payment_status=$8,
      submitted_at=case when $7='draft' then null else now() end, updated_at=now() where id=$1`,
      [o.id, s.name, json(input), json(priced.summary), d.notes, priced.paise, status, paid ? "paid" : "unpaid"]);
    if (status !== "draft") {
      await addEvent(q, o.id, status, userId);
      if (s.consent_text) await q.query("update orders set consent_text=$2, consent_at=now() where id=$1", [o.id, s.consent_text]);
    }
    if (paid) await issueInvoice(q, o.id, "charge");
    if (status !== "draft") {
      await shareOut(q);
      const [w] = await q.query("select w.name from orders x join users w on w.id=x.assigned_to where x.id=$1", [o.id]);
      await tellOwners(q, o, `New order KE-${o.number}`, `${s.name}, ${quote ? "needs a quote" : rupees(priced.paise!)}. ${w ? `Given to ${w.name}.` : "Nobody has it yet."}`);
    }
    if (submit && status === "draft") return { ok: false as const, errors: {}, shortPaise: priced.paise! - (await balance(q, userId)) };
    return { ok: true as const, id: o.id, number: o.number };
  });
}

export const deleteDraft = async (db: Db, userId: string, id: string) =>
  (await db.query("delete from orders where id=$1 and user_id=$2 and status='draft' returning id", [id, userId])).length > 0;

const isId = (s: string) => z.uuid().safeParse(s).success;
const like = (s: string) => `%${s.trim().replace(/[\\%_]/g, "\\$&")}%`;
const orderNo = (s: string) => s.trim().replace(/^ke-?/i, "");
export const PAGE = 25;

export async function getOrder(db: Db, id: string, userId?: string) {
  if (!isId(id)) return null;
  await expireQuotes(db);
  const [o] = await db.query<Order>("select * from orders where id=$1 and ($2::uuid is null or user_id=$2::uuid)", [id, userId ?? null]);
  if (!o) return null;
  const files = await db.query<FileRow>("select id,name,mime,size,doc_key from files where order_id=$1 and kind='customer' and status='ready' order by created_at", [id]);
  return { ...o, files };
}

export type OrderListItem = Order & { customer: string; customer_mobile: string; worker: string | null };
/** `userId` limits the list to one customer; without it (admin) drafts are left out. */
export async function listOrders(db: Db, f: { userId?: string; q?: string; status?: string; page?: number; worker?: string }) {
  await expireQuotes(db);
  const q = (f.q ?? "").trim().slice(0, 100);
  const status = f.status && (f.status === "open" || Object.hasOwn(STATUSES, f.status)) ? f.status : null, worker = f.worker && isId(f.worker) ? f.worker : null;
  const page = Math.max(1, Math.min(10000, Math.floor(f.page || 1)));
  const where = `($1::uuid is null and o.status<>'draft' or o.user_id=$1::uuid) and ($2::text is null or o.status=$2 or ($2='open' and ${OPEN})) and ($6::uuid is null or o.assigned_to=$6::uuid)
    and ($3::text='' or o.number::text=$5 or o.service_name ilike $4 or ($1::uuid is null and (u.name ilike $4 or u.mobile like $4)))`;
  const params = [f.userId ?? null, status, q, like(q), orderNo(q), worker];
  const rows = await db.query<OrderListItem>(`select o.*, u.name customer, u.mobile customer_mobile, w.name worker from orders o join users u on u.id=o.user_id left join users w on w.id=o.assigned_to
    where ${where} order by coalesce(o.submitted_at,o.updated_at) desc, o.number desc limit ${PAGE} offset ${(page - 1) * PAGE}`, params);
  const [c] = await db.query(`select count(*)::int n from orders o join users u on u.id=o.user_id where ${where}`, params);
  return { rows, total: c.n as number, page, pages: Math.max(1, Math.ceil(c.n / PAGE)) };
}

export async function countByStatus(db: Db, userId?: string): Promise<Partial<Record<Status, number>>> {
  await expireQuotes(db);
  const rows = await db.query("select status, count(*)::int n from orders where ($1::uuid is null and status<>'draft' or user_id=$1::uuid) group by status", [userId ?? null]);
  return Object.fromEntries(rows.map((r) => [r.status, r.n]));
}

/** Orders where work is stopped until this customer answers: a quote, or a design to approve. */
export async function waitingForCustomer(db: Db, userId: string) {
  await expireQuotes(db);
  return db.query<Order>(`select * from orders o where user_id=$1 and (status='quote_sent' or (status='design_approval' and exists (select 1 from designs d where d.order_id=o.id and d.status='sent')))
    order by submitted_at desc limit 5`, [userId]);
}

export async function listCustomers(db: Db, search = "", page = 1) {
  const q = search.trim().slice(0, 100);
  page = Math.max(1, Math.min(10000, Math.floor(page || 1)));
  const where = "role='customer' and ($1='' or name ilike $2 or email ilike $2 or mobile like $2 or shop_name ilike $2)";
  const rows = await db.query<User & { orders: number }>(`select id,name,mobile,email,shop_name,role,status,created_at,wallet_paise,
    (select count(*)::int from orders o where o.user_id=users.id and o.status<>'draft') orders
    from users where ${where} order by created_at desc limit ${PAGE} offset ${(page - 1) * PAGE}`, [q, like(q)]);
  const [c] = await db.query(`select count(*)::int n from users where ${where}`, [q, like(q)]);
  return { rows, total: c.n as number, page, pages: Math.max(1, Math.ceil(c.n / PAGE)) };
}
export async function getCustomer(db: Db, id: string) {
  if (!isId(id)) return null;
  const [u] = await db.query<User>("select id,name,mobile,email,shop_name,role,status,created_at,wallet_paise from users where id=$1 and role='customer'", [id]);
  return u ?? null;
}
export async function setBlocked(db: Db, id: string, blocked: boolean, by: string | null = null) {
  if (!isId(id)) return;
  await db.tx(async (q) => {
    const [u] = await q.query("update users set status=$2 where id=$1 and role='customer' returning id, name", [id, blocked ? "blocked" : "active"]);
    if (u) await log(q, by, blocked ? "Blocked customer" : "Unblocked customer", u.name);
    if (u && blocked) await q.query("delete from sessions where user_id=$1", [id]);
  });
}
