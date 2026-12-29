import { notFound } from "next/navigation";
import { Catalogue } from "@/components/service-grid";
import { listServices } from "@/lib/core/services";
import { CATEGORIES, type Category } from "@/lib/core/types";
import { getDb, requireCustomer } from "@/lib/server";
export default async function Page({ params }: { params: Promise<{ category: string }> }) {
  await requireCustomer();
  const { category } = await params;
  if (!Object.hasOwn(CATEGORIES, category)) notFound();
  return <Catalogue all={await listServices(await getDb(), true)} category={category as Category} />;
}
