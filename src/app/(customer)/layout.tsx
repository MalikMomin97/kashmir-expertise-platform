import { Shell } from "@/components/shell";
import { rupees } from "@/lib/core/pricing";
import { listServices } from "@/lib/core/services";
import { listVisitServices } from "@/lib/core/visits";
import { getDb, requireCustomer } from "@/lib/server";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requireCustomer(), db = await getDb();
  const csc = (await listServices(db, true)).some((s) => s.category === "csc"), visits = (await listVisitServices(db, true)).length > 0;
  return <Shell name={u.name} wallet={rupees(u.wallet_paise)} nav={[{ href: "/dashboard", label: "Dashboard" }, { href: "/printing", label: "Printing" }, { href: "/design", label: "Design" }, { href: "/cards", label: "Cards" }, { href: "/gifts", label: "Gifts" }, ...(csc ? [{ href: "/csc", label: "CSC services" }] : []), ...(visits ? [{ href: "/visits", label: "Visits" }] : []), { href: "/orders", label: "My orders" }, { href: "/wallet", label: "Wallet" }, { href: "/support", label: "Support" }, { href: "/profile", label: "Profile" }]}>{children}</Shell>;
}
