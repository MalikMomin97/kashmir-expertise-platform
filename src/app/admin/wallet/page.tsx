import Link from "next/link";
import { notFound } from "next/navigation";
import { Ledger } from "@/components/ledger";
import { Head, one, type SP } from "@/components/ui";
import { getCustomer } from "@/lib/core/orders";
import { rupees } from "@/lib/core/pricing";
import { walletTotal } from "@/lib/core/wallet";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Wallet" };
export default async function Page({ searchParams }: SP) {
  await requireStaff("wallet");
  const sp = await searchParams, db = await getDb(), id = one(sp.customer), c = id ? await getCustomer(db, id) : null;
  if (id && !c) notFound();
  return <><Head title={c ? `${c.name}: wallet` : "Wallet"}>{c && <Link className="link" href="/admin/wallet">See all customers</Link>}</Head>
    <p className="-mt-3 mb-6">{c ? "Balance" : "Total held for all customers"}: <strong className="tabular-nums">{rupees(c ? c.wallet_paise : await walletTotal(db))}</strong></p><Ledger userId={c?.id} sp={sp} admin /></>;
}
