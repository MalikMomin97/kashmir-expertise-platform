import { cookies } from "next/headers";
import { Bell } from "@/components/bell";
import { Shell } from "@/components/shell";
import { can, type Permission } from "@/lib/core/staff";
import { requireStaff } from "@/lib/server";
/** Address, name, who may see it, and the heading it sits under. */
const NAV: [string, string, Permission | "owner" | null, string?][] = [["", "Dashboard", null], ["/orders", "Orders", "orders"], ["/support", "Support", "support"],
  ["/customers", "Customers", "customers", "Shop"], ["/payments", "Payments", "wallet", "Shop"], ["/services", "Services and prices", "services", "Shop"], ["/reports", "Reports", "reports", "Shop"],
  ["/staff", "Staff", "owner", "Manage"], ["/activity", "Activity", "owner", "Manage"], ["/settings", "Settings", "owner", "Manage"], ["/account", "Account", null]];
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requireStaff();
  return <Shell small={(await cookies()).get("ke-menu")?.value === "small"} bell={<Bell />} name={`${u.name} (${u.role})`} nav={NAV.filter(([, , p]) => !p || (p === "owner" ? u.role === "owner" : can(u, p))).map(([href, label, , group]) => ({ href: "/admin" + href, label, group }))}>{children}</Shell>;
}
