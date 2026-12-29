import { cookies } from "next/headers";
import { Shell } from "@/components/shell";
import { rupees } from "@/lib/core/pricing";
import { requireCustomer } from "@/lib/server";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requireCustomer();
  return <Shell small={(await cookies()).get("ke-menu")?.value === "small"} name={u.name} wallet={rupees(u.wallet_paise)} nav={[{ href: "/dashboard", label: "Home" }, { href: "/services", label: "Services" }, { href: "/orders", label: "My orders" }, { href: "/wallet", label: "Wallet" }, { href: "/support", label: "Support" }, { href: "/profile", label: "Profile" }]}>{children}</Shell>;
}
