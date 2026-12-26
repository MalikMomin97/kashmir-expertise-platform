import Link from "next/link";
import { Empty, Pages, one } from "./ui";
import { rupees } from "@/lib/core/pricing";
import { ENTRY_TYPES, ledger } from "@/lib/core/wallet";
import { orderNumber, when } from "@/lib/format";
import { getDb } from "@/lib/server";

/** The page that shows this has already checked who may see `userId`. */
export async function Ledger({ userId, sp, admin }: { userId?: string; sp: Record<string, string | string[] | undefined>; admin?: boolean }) {
  const f = { type: one(sp.type), from: one(sp.from), to: one(sp.to) }, customer = admin ? userId : undefined;
  const r = await ledger(await getDb(), { userId, ...f }, Number(one(sp.page)));
  const params = { ...f, customer };
  const csv = "/api/wallet/export?" + new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1]));
  return <><form className="mb-4 flex flex-wrap items-end gap-3">{customer && <input type="hidden" name="customer" value={customer} />}
      <div><label className="label" htmlFor="from">From</label><input id="from" name="from" type="date" className="input" defaultValue={f.from} /></div>
      <div><label className="label" htmlFor="to">To</label><input id="to" name="to" type="date" className="input" defaultValue={f.to} /></div>
      <div><label className="label" htmlFor="type">Type</label><select id="type" name="type" className="input" defaultValue={f.type ?? ""}><option value="">All entries</option>{Object.entries(ENTRY_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <button className="btn-quiet">Show</button>{r.total > 0 && <a className="btn-quiet" href={csv}>Download CSV</a>}</form>
    {r.rows.length ? <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">{r.rows.map((e) => <li key={e.id} className="grid grid-cols-[1fr_auto] gap-x-4 p-4">
      <div className="min-w-0"><p className="break-words font-medium">{ENTRY_TYPES[e.type]}{e.order_id && <span className="font-normal"> for <Link className="link" href={`${admin ? "/admin" : ""}/orders/${e.order_id}`}>{orderNumber(e.order_number!)} {e.order_name}</Link></span>}</p>
        {e.reason && <p className="break-words">{e.reason}</p>}<p className="text-sm text-mute">{when(e.created_at)}{admin && <> · <Link className="underline" href={`/admin/customers/${e.user_id}`}>{e.customer}</Link>{e.staff && ` · by ${e.staff}`}</>}</p></div>
      <div className="text-right tabular-nums"><p className={`font-semibold ${e.amount_paise > 0 ? "text-pine" : ""}`}>{e.amount_paise > 0 ? "+" : "−"}{rupees(Math.abs(e.amount_paise))}</p><p className="text-sm text-mute">Balance {rupees(e.balance_after)}</p></div></li>)}</ul>
      : <Empty>{f.type || f.from || f.to ? "No entries match these filters." : "No wallet entries yet."}</Empty>}<Pages page={r.page} pages={r.pages} params={params} /></>;
}
