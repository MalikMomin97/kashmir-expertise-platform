import { ServiceBrowser } from "@/components/service-browser";
import { Empty, Head } from "@/components/ui";
import { tiles } from "@/lib/core/service-list";
import { listServices } from "@/lib/core/services";
import { getDb, requireCustomer } from "@/lib/server";
export const metadata = { title: "Services" };
export default async function Page() {
  await requireCustomer();
  const services = tiles(await listServices(await getDb(), true));
  return <><Head title="Services" />{services.length ? <ServiceBrowser services={services} /> : <Empty>Nothing is available here right now.</Empty>}</>;
}
