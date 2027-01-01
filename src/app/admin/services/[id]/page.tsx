import { notFound } from "next/navigation";
import { ServiceEditor } from "@/components/service-editor";
import { Head, one, type SP } from "@/components/ui";
import { categoriesOf, listQuery } from "@/lib/core/service-list";
import { getService, listServices } from "@/lib/core/services";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Edit service" };
export default async function Page({ params, searchParams }: SP & { params: Promise<{ id: string }> }) {
  await requireStaff("services");
  const { id } = await params, db = await getDb(), s = id === "new" ? null : await getService(db, id);
  if (id !== "new" && !s) notFound();
  return <><Head title={s?.name ?? "Add service"} /><ServiceEditor service={s ? { ...s } : null} categories={categoriesOf(await listServices(db, false))} back={listQuery(one((await searchParams).back) ?? "").toString()} /></>;
}
