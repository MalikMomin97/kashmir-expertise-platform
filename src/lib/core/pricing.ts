import type { OrderInput, Service, SummaryLine } from "./types.ts";

export const MAX_ORDER_PAISE = 1_000_000_000; // ₹1 crore
export type Priced = { errors: Record<string, string>; paise: number | null; summary: SummaryLine[] };

/** Runs in the browser for the live price and again on the server, whose answer is the only one used. */
export function priceOrder(s: Pick<Service, "pricing" | "fields">, input: OrderInput): Priced {
  const errors: Record<string, string> = {};
  const summary: SummaryLine[] = [];
  const { mode, basePaise, minPaise, unitLabel, maxQuantity } = s.pricing;
  const qty = input.quantity;
  if (qty === null || !Number.isInteger(qty) || qty < 1) errors.quantity = "Enter a quantity of 1 or more.";
  else if (qty > maxQuantity) errors.quantity = `The most you can order online is ${maxQuantity}.`;

  let area = 1;
  if (mode === "area") {
    for (const k of ["width", "height"] as const) {
      const v = input[k];
      if (v === null || !Number.isFinite(v) || v <= 0) errors[k] = `Enter the ${k} in feet.`;
      else if (v > 200) errors[k] = "The largest size is 200 feet.";
      else area *= v;
    }
    if (!errors.width && !errors.height) summary.push({ label: "Size", value: `${input.width} × ${input.height} ft` });
  }

  let unit = basePaise;
  for (const f of s.fields) {
    const v = (input.options[f.key] ?? "").trim();
    if (!v) { if (f.required) errors[f.key] = f.type === "select" ? "Choose one of these." : "Please fill this in."; continue; }
    if (f.type === "select") {
      const o = f.options.find((x) => x.label === v);
      if (!o) { errors[f.key] = "Please choose again. That choice has changed."; continue; }
      unit += o.addPaise;
    } else if (v.length > 300) { errors[f.key] = "Keep this under 300 characters."; continue; }
    summary.push({ label: f.label, value: v });
  }
  if (!errors.quantity) summary.push({ label: "Quantity", value: `${qty} × ${unitLabel}` });
  if (Object.keys(errors).length || mode === "quote") return { errors, paise: null, summary };
  const paise = Math.max(minPaise, 100, Math.round(unit * area * qty!));
  if (paise > MAX_ORDER_PAISE) return { errors: { quantity: "This order is too large to place online. Please contact us." }, paise: null, summary };
  return { errors, paise, summary };
}

/** How the total is made up, for showing beside it. The lines always add up to `total`. */
export function priceLines(s: Pick<Service, "pricing" | "fields" | "name">, input: OrderInput, total: number | null): { label: string; paise: number }[] {
  if (total === null || !input.quantity) return [];
  const area = s.pricing.mode === "area" ? input.width! * input.height! : 1, times = area * input.quantity, lines = [{ label: `${s.name}, ${input.quantity} × ${s.pricing.unitLabel}`, paise: Math.round(s.pricing.basePaise * times) }];
  for (const f of s.fields) {
    const o = f.type === "select" && f.options.find((x) => x.label === input.options[f.key]);
    if (o) lines.push({ label: `${f.label}: ${o.label}`, paise: Math.round(o.addPaise * times) });
  }
  const rest = total - lines.reduce((n, l) => n + l.paise, 0);
  if (Math.abs(rest) >= 100) lines.push({ label: "To reach the smallest order charge", paise: rest }); else lines[0].paise += rest;
  return lines;
}

export const rupees = (p: number) =>
  "₹" + (p / 100).toLocaleString("en-IN", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 });

/** "From" only when a choice can make it cost more. */
export function startingPrice(s: Pick<Service, "pricing" | "fields">): string {
  const p = s.pricing;
  return p.mode === "quote" ? "Price on request" : `${s.fields.some((f) => f.options.some((o) => o.addPaise > 0)) ? "From " : ""}${rupees(p.basePaise)} / ${p.mode === "area" ? "sq ft" : p.unitLabel}`;
}
/** "250" or "250.50" to paise; null when it is not a plain amount. */
export function parseRupees(s: string): number | null {
  const t = s.trim().replace(/[₹,\s]/g, "");
  return /^\d{1,9}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}
