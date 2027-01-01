import { openTicketAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { TicketList } from "@/components/ticket-list";
import { Empty, Head, Pages, one, type SP } from "@/components/ui";
import { listTickets } from "@/lib/core/workflow";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Support" };
export default async function Page({ searchParams }: SP) {
  const u = await requireCustomer(), r = await listTickets(await getDb(), u.id, undefined, Number(one((await searchParams).page)));
  return <><Head title="Support"><a className="btn-quiet" href="https://wa.me/918082590076">WhatsApp us</a></Head><div className="grid items-start gap-5 lg:grid-cols-2"><section><h2 className="mb-3">Your tickets</h2>{r.rows.length ? <TicketList rows={r.rows} base="/support" /> : <Empty>No tickets yet.</Empty>}<Pages page={r.page} pages={r.pages} params={{}} /></section>
    <section className="card"><h2 className="mb-1">New ticket</h2><p className="mb-4 text-mute">For a question about one order, use the messages on that order.</p><ActionForm action={openTicketAction} submit="Send" fields={[{ name: "subject", label: "Subject" }, { name: "body", label: "How can we help?", rows: 4 }]} upload={{ label: "Attach files", max: 5, optional: true, shrink: true }} /></section></div></>;
}
