import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server";
export default async function Home() {
  const u = await currentUser();
  redirect(!u ? "/login" : u.role === "customer" ? "/dashboard" : "/admin");
}
