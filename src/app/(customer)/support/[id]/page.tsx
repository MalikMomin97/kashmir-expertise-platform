import { notFound } from "next/navigation";
import { closeTicketAction, replyTicketAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Thread } from "@/components/thread";
import { T_STATUS } from "@/components/ticket-list";
import { Head } from "@/components/ui";
import { getTicket } from "@/lib/core/workflow";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Ticket" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireCustomer(), t = await getTicket(await getDb(), (await params).id, u.id);
  if (!t) notFound();
  return <><Head title={t.subject}><span>{T_STATUS[t.status]}</span></Head><section className="card"><Thread messages={t.messages} shop={false} /><ActionForm action={replyTicketAction} submit={t.status === "closed" ? "Reply and reopen" : "Reply"} hidden={{ ticketId: t.id }} fields={[{ name: "body", label: "Your reply", rows: 3 }]} upload={{ label: "Attach files", max: 5, optional: true, shrink: true }} /></section>
    {t.status !== "closed" && <form action={closeTicketAction} className="mt-4"><input type="hidden" name="ticketId" value={t.id} /><button className="btn-quiet">This is solved, close it</button></form>}</>;
}
