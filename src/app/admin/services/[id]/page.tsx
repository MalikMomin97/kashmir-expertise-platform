import { notFound } from "next/navigation";
import { ServiceEditor } from "@/components/service-editor";
import { Head } from "@/components/ui";
import { getService } from "@/lib/core/services";
import { getDb, requireStaff } from "@/lib/server";
export const metadata = { title: "Edit service" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("services");
  const { id } = await params, s = id === "new" ? null : await getService(await getDb(), id);
  if (id !== "new" && !s) notFound();
  return <><Head title={s?.name ?? "Add service"} /><ServiceEditor service={s ? { ...s } : null} /></>;
}
