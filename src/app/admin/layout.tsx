import { Bell } from "@/components/bell";
import { Shell } from "@/components/shell";
import { can, type Permission } from "@/lib/core/staff";
import { requireStaff } from "@/lib/server";
const NAV: [string, string, Permission | "owner" | null][] = [["", "Dashboard", null], ["/orders", "Orders", "orders"], ["/support", "Support", "support"], ["/visits", "Visits", "bookings"], ["/services", "Services and prices", "services"], ["/customers", "Customers", "customers"], ["/wallet", "Wallets", "wallet"], ["/reports", "Reports", "reports"], ["/staff", "Staff", "owner"], ["/activity", "Activity", "owner"], ["/settings", "Settings", "owner"], ["/account", "Account", null]];
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requireStaff();
  return <Shell bell={<Bell />} name={`${u.name} (${u.role})`} nav={NAV.filter(([, , p]) => !p || (p === "owner" ? u.role === "owner" : can(u, p))).map(([href, label]) => ({ href: "/admin" + href, label }))}>{children}</Shell>;
}
