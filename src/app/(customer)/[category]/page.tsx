import { notFound } from "next/navigation";
import { ServiceGrid } from "@/components/service-grid";
import { Empty, Head } from "@/components/ui";
import { listServices } from "@/lib/core/services";
import { CATEGORIES, type Category } from "@/lib/core/types";
import { getDb, requireCustomer } from "@/lib/server";
export default async function Page({ params }: { params: Promise<{ category: string }> }) {
  await requireCustomer();
  const { category } = await params;
  if (!Object.hasOwn(CATEGORIES, category)) notFound();
  const services = (await listServices(await getDb(), true)).filter((s) => s.category === category);
  return <><Head title={CATEGORIES[category as Category]} />{services.length ? <ServiceGrid services={services} /> : <Empty>Nothing is available here right now.</Empty>}</>;
}
