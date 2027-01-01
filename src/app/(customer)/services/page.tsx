import { Catalogue } from "@/components/service-grid";
import { one, type SP } from "@/components/ui";
import { listServices } from "@/lib/core/services";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Services" };
export default async function Page({ searchParams }: SP) {
  await requireCustomer();
  const sp = await searchParams;
  return <Catalogue all={await listServices(await getDb(), true)} q={one(sp.q)?.slice(0, 100)} category={one(sp.category)?.slice(0, 60)} />;
}
