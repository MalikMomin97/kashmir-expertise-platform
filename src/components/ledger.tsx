import Link from "next/link";
import { Empty, Pages, one } from "./ui";
import { ENTRY_TYPES, ledger } from "@/lib/core/payments";
import { rupees } from "@/lib/core/pricing";
import { orderNumber, when } from "@/lib/format";
import { getDb } from "@/lib/server";

/** For staff only. The page that shows this has already checked who may see it. */
export async function Ledger({ userId, sp }: { userId?: string; sp: Record<string, string | string[] | undefined> }) {
  const f = { type: one(sp.type), from: one(sp.from), to: one(sp.to) }, params = { ...f, customer: userId };
  const r = await ledger(await getDb(), { userId, ...f }, Number(one(sp.page)));
  const csv = "/api/payments/export?" + new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1]));
  return <><form className="mb-4 flex flex-wrap items-end gap-3">{userId && <input type="hidden" name="customer" value={userId} />}
      <div><label className="label" htmlFor="from">From</label><input id="from" name="from" type="date" className="input" defaultValue={f.from} /></div>
      <div><label className="label" htmlFor="to">To</label><input id="to" name="to" type="date" className="input" defaultValue={f.to} /></div>
      <div><label className="label" htmlFor="type">Type</label><select id="type" name="type" className="input" defaultValue={f.type ?? ""}><option value="">All payments</option>{Object.entries(ENTRY_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <button className="btn-quiet">Show</button>{r.total > 0 && <a className="btn-quiet" href={csv}>Download CSV</a>}</form>
    {r.rows.length ? <ul className="list">{r.rows.map((e) => <li key={e.id} className="grid grid-cols-[1fr_auto] gap-x-4 p-4">
      <div className="min-w-0"><p className="break-words font-medium">{ENTRY_TYPES[e.type]}<span className="font-normal"> for <Link className="link" href={`/admin/orders/${e.order_id}`}>{orderNumber(e.order_number)} {e.order_name}</Link></span></p>
        {e.reason && <p className="break-words">{e.reason}</p>}<p className="text-sm text-mute">{when(e.created_at)} · <Link className="underline" href={`/admin/customers/${e.user_id}`}>{e.customer}</Link>{e.staff && ` · by ${e.staff}`}</p></div>
      <p className={`text-right font-semibold tabular-nums ${e.amount_paise > 0 ? "text-pine" : ""}`}>{e.amount_paise > 0 ? "+" : "−"}{rupees(Math.abs(e.amount_paise))}</p></li>)}</ul>
      : <Empty>{f.type || f.from || f.to ? "No payments match these filters." : "No payments yet."}</Empty>}<Pages page={r.page} pages={r.pages} params={params} /></>;
}
