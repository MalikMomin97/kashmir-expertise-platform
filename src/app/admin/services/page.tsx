import Link from "next/link";
import { Head, Notice, one, type SP } from "@/components/ui";
import { startingPrice } from "@/lib/core/pricing";
import { listServices } from "@/lib/core/services";
import { CATEGORIES } from "@/lib/core/types";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Services" };
export default async function Page({ searchParams }: SP) {
  await requireStaff("services");
  const services = await listServices(await getDb(), false);
  return <>{one((await searchParams).saved) && <Notice>Service saved. Customers see the change now.</Notice>}<Head title="Services"><Link className="btn" href="/admin/services/new">Add service</Link></Head>
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">{services.map((s) => <li key={s.id}><Link className="grid gap-1 p-4 hover:bg-paper sm:grid-cols-[1fr_14rem_6rem] sm:items-center" href={`/admin/services/${s.id}`}>
      <span><span className="font-medium">{s.name}</span> <span className="text-sm text-mute">{CATEGORIES[s.category]}</span></span><span>{startingPrice(s)}</span><span className={s.active ? "text-pine" : "text-mute"}>{s.active ? "On" : "Off"}</span></Link></li>)}</ul></>;
}
