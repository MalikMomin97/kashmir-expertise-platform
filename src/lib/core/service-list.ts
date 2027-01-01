import { startingPrice } from "./pricing.ts";
import { SECTIONS, type Service } from "./types.ts";

/** What the browser needs to list a service, and nothing more. */
export type Tile = Pick<Service, "id" | "code" | "name" | "description" | "category" | "section"> & { price: string };
export const tiles = (all: Service[]): Tile[] => all.map((s) => ({ id: s.id, code: s.code, name: s.name, description: s.description, category: s.category, section: s.section, price: startingPrice(s) }));
/** What to show first, from the page's address. */
export const startAt = (group = "", category = "", q = "") => ({ group: (SECTIONS as readonly string[]).includes(group) ? group : "", category: category.slice(0, 60), q: q.slice(0, 100) });

/** In the order the services are listed. */
export const categoriesOf = (all: Pick<Service, "category">[]) => [...new Set(all.map((s) => s.category))];
export type ServiceFilter = { q?: string; group?: string; category?: string; price?: string };
/** Every word has to appear somewhere in the ID, name, category or description. */
export function filterServices<T extends Tile | Service>(all: T[], f: ServiceFilter): T[] {
  const words = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((s) => (!f.group || s.section === f.group) && (!f.category || s.category === f.category) && (!f.price || !("pricing" in s) || (s.pricing.mode === "quote") === (f.price === "none"))
    && words.every((w) => `${s.code} ${s.name} ${s.section} ${s.category} ${s.description}`.toLowerCase().includes(w)));
}
/** The filters of the admin list, so saving a service returns to the same place. Anything else in the text is dropped. */
export function listQuery(raw: string) {
  const from = new URLSearchParams(raw), to = new URLSearchParams();
  for (const k of ["q", "group", "category", "price", "page"]) { const v = from.get(k); if (v) to.set(k, v.slice(0, 100)); }
  return to;
}
