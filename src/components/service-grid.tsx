import Link from "next/link";
import { startingPrice } from "@/lib/core/pricing";
import type { Service } from "@/lib/core/types";
export const ServiceGrid = ({ services }: { services: Service[] }) =>
  <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{services.map((s) => <li key={s.id}>
    <Link href={`/order/${s.id}`} className="card flex h-full flex-col hover:border-pine"><span className="text-lg font-semibold">{s.name}</span>
      <span className="mb-4 mt-1 flex-1 text-mute">{s.description}</span><span className="font-medium">{startingPrice(s)}</span>
      <span className="mt-1 text-pine underline underline-offset-2">{s.pricing.mode === "quote" ? "Request a quote" : "Order now"}</span></Link></li>)}</ul>;
