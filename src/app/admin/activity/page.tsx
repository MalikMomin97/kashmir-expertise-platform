import { Empty, Head, Pages, one, type SP } from "@/components/ui";
import { activity } from "@/lib/core/events";
import { when } from "@/lib/format";
import { getDb, requireOwner } from "@/lib/server";
export const metadata = { title: "Activity" };
export default async function Page({ searchParams }: SP) {
  await requireOwner();
  const r = await activity(await getDb(), Number(one((await searchParams).page)));
  return <><Head title="Activity" /><p className="-mt-4 mb-5 text-mute">What you and your staff changed. Entries cannot be edited.</p>{r.rows.length ? <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">{r.rows.map((a) => <li key={a.id} className="p-4"><p><span className="font-medium">{a.action}</span>: {a.record}</p>{a.detail && <p className="break-words">{a.detail}</p>}<p className="text-sm text-mute">{a.name ?? "System"} · {when(a.created_at)}</p></li>)}</ul> : <Empty>Nothing yet.</Empty>}<Pages page={r.page} pages={r.pages} params={{}} /></>;
}
