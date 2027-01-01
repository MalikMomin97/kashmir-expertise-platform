import Link from "next/link";
import { notFound } from "next/navigation";
import { Ledger } from "@/components/ledger";
import { Head, one, type SP } from "@/components/ui";
import { getCustomer } from "@/lib/core/orders";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Payments" };
export default async function Page({ searchParams }: SP) {
  await requireStaff("wallet");
  const sp = await searchParams, db = await getDb(), id = one(sp.customer), c = id ? await getCustomer(db, id) : null;
  if (id && !c) notFound();
  return <><Head title={c ? `${c.name}: payments` : "Payments"}>{c && <Link className="link" href="/admin/payments">See all customers</Link>}</Head><Ledger userId={c?.id} sp={sp} /></>;
}
