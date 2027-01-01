import { notFound } from "next/navigation";
import { closeTicketAction, replyTicketAction } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Thread } from "@/components/thread";
import { T_STATUS } from "@/components/ticket-list";
import { Head } from "@/components/ui";
import { getTicket } from "@/lib/core/workflow";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Ticket" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("support");
  const t = await getTicket(await getDb(), (await params).id, null);
  if (!t) notFound();
  return <><Head title={t.subject}><span>{T_STATUS[t.status]}</span></Head><p className="-mt-4 mb-5 text-mute">T-{t.number} from {t.customer}, <a href={`tel:+91${t.customer_mobile}`}>{t.customer_mobile}</a></p>
    <section className="card"><Thread messages={t.messages} shop /><ActionForm action={replyTicketAction} submit="Save" hidden={{ ticketId: t.id }} fields={[{ name: "who", label: "Who can see it", options: [["customer", "Customer and staff"], ["staff", "Staff only"]], value: "customer" }, { name: "body", label: "Reply", rows: 3 }]} upload={{ label: "Attach files", max: 5, optional: true, shrink: true }} /></section>
    {t.status !== "closed" && <form action={closeTicketAction} className="mt-4"><input type="hidden" name="ticketId" value={t.id} /><button className="btn-quiet">Close ticket</button></form>}</>;
}
