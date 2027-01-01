import type { Service } from "./types.ts";

/** In the order the services are listed. */
export const categoriesOf = (all: Pick<Service, "category">[]) => [...new Set(all.map((s) => s.category))];
export type ServiceFilter = { q?: string; category?: string; price?: string };
/** Every word has to appear somewhere in the ID, name, category or description. */
export function filterServices(all: Service[], f: ServiceFilter) {
  const words = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((s) => (!f.category || s.category === f.category) && (f.price !== "none" || s.pricing.mode === "quote") && (f.price !== "set" || s.pricing.mode !== "quote")
    && words.every((w) => `${s.code} ${s.name} ${s.category} ${s.description}`.toLowerCase().includes(w)));
}
/** The filters of the admin list, so saving a service returns to the same place. Anything else in the text is dropped. */
export function listQuery(raw: string) {
  const from = new URLSearchParams(raw), to = new URLSearchParams();
  for (const k of ["q", "category", "price", "page"]) { const v = from.get(k); if (v) to.set(k, v.slice(0, 100)); }
  return to;
}
