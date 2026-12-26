import { bookAction, visitAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Empty, Head } from "@/components/ui";
import { listBookings, listSlots, listVisitServices } from "@/lib/core/visits";
import { when } from "@/lib/format";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Visits" };
const V_STATUS = { booked: "Booked", attended: "Done", missed: "Missed", cancelled: "Cancelled" };
export default async function Page() {
  const u = await requireCustomer(), db = await getDb(), services = await listVisitServices(db, true), slots = await listSlots(db, true), mine = await listBookings(db, u.id);
  return <><Head title="Visits" /><div className="grid items-start gap-5 lg:grid-cols-2"><section className="card"><h2 className="mb-3">Book a visit</h2>{services.length && slots.length ? <ActionForm action={bookAction} submit="Book visit" fields={[{ name: "service", label: "What you need", options: services.map((s) => [s.id, s.name]) }, { name: "slot", label: "Time", options: slots.map((s) => [s.id, when(s.starts_at)]) }]} /> : <p className="text-mute">There are no visit times to book right now.</p>}
      {services.map((s) => <details key={s.id} className="mt-4 border-t border-line pt-3"><summary className="cursor-pointer font-medium">What to bring: {s.name}</summary><p className="mt-2 text-mute">{s.description}</p><ul className="mt-2 list-disc pl-5">{s.documents.map((d) => <li key={d}>{d}</li>)}</ul></details>)}</section>
    <section><h2 className="mb-3">Your visits</h2>{mine.length ? <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">{mine.map((b) => <li key={b.id} className="flex items-center justify-between gap-3 p-4"><span><span className="font-medium">{b.service}</span><span className="block">{when(b.starts_at)}</span><span className="text-sm text-mute">V-{b.number} · {V_STATUS[b.status]}{b.cancel_reason && `: ${b.cancel_reason}`}</span></span>
      {b.status === "booked" && new Date(b.starts_at) > new Date() && <form action={visitAction}><input type="hidden" name="id" value={b.id} /><button className="btn-quiet text-danger" name="status" value="cancelled">Cancel</button></form>}</li>)}</ul> : <Empty>No visits yet.</Empty>}</section></div></>;
}
