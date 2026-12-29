import { Shell } from "@/components/shell";
import { rupees } from "@/lib/core/pricing";
import { listVisitServices } from "@/lib/core/visits";
import { getDb, requireCustomer } from "@/lib/server";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requireCustomer(), visits = (await listVisitServices(await getDb(), true)).length > 0;
  return <Shell name={u.name} wallet={rupees(u.wallet_paise)} nav={[{ href: "/dashboard", label: "Home" }, { href: "/services", label: "Services" }, { href: "/orders", label: "My orders" }, { href: "/wallet", label: "Wallet" }, ...(visits ? [{ href: "/visits", label: "Visits" }] : []), { href: "/support", label: "Support" }, { href: "/profile", label: "Profile" }]}>{children}</Shell>;
}
