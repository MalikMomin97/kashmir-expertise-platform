import Link from "next/link";
import { TicketList } from "@/components/ticket-list";
import { Empty, Head, Pages, one, type SP } from "@/components/ui";
import { listTickets } from "@/lib/core/workflow";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Support" };
export default async function Page({ searchParams }: SP) {
  await requireStaff("support");
  const sp = await searchParams, status = one(sp.status), r = await listTickets(await getDb(), null, status, Number(one(sp.page)));
  return <><Head title="Support" /><nav aria-label="Ticket status" className="mb-5 flex flex-wrap gap-2">{[["", "All"], ["open", "Open"], ["answered", "Answered"], ["closed", "Closed"]].map(([v, l]) => <Link key={v} href={v ? `?status=${v}` : "?"} aria-current={(status ?? "") === v ? "page" : undefined} className="btn-quiet aria-[current=page]:border-pine aria-[current=page]:bg-tint">{l}</Link>)}</nav>
    {r.rows.length ? <TicketList rows={r.rows} base="/admin/support" admin /> : <Empty>No tickets here.</Empty>}<Pages page={r.page} pages={r.pages} params={{ status }} /></>;
}
