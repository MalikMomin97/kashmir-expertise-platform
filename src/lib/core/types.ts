export const CATEGORIES = { printing: "Printing", design: "Design", cards: "Cards", gifts: "Gifts", csc: "CSC services" } as const;
export type Category = keyof typeof CATEGORIES;

export const STATUSES = {
  draft: "Draft", quote_requested: "Quote requested", quote_sent: "Quote sent", received: "Received",
  design_approval: "Design approval", in_progress: "In progress", ready: "Ready", completed: "Completed", cancelled: "Cancelled",
} as const;
export type Status = keyof typeof STATUSES;

export type Pricing = {
  mode: "fixed" | "area" | "quote";
  basePaise: number;      // per unit, or per square foot
  minPaise: number;       // smallest charge for one order
  unitLabel: string;      // "pack of 100", "banner"
  maxQuantity: number;
};
export type Field = {
  key: string; label: string; type: "select" | "text"; required: boolean;
  options: { label: string; addPaise: number }[];
};
export type Doc = { key: string; label: string; required: boolean };
export type Service = {
  id: string; name: string; category: Category; description: string;
  pricing: Pricing; fields: Field[]; active: boolean; sort: number;
  documents: Doc[]; consent_text: string; approval_ref: string;
};
export type OrderInput = { quantity: number | null; width: number | null; height: number | null; options: Record<string, string> };
export type SummaryLine = { label: string; value: string };
export type FileRow = { id: string; name: string; mime: string; size: number; doc_key?: string | null };
export type Order = {
  id: string; number: number; user_id: string; service_id: string; service_name: string; input: OrderInput;
  summary: SummaryLine[]; notes: string; price_paise: number | null; payment_status: string; status: Status;
  assigned_to: string | null; expected_date: Date | string | null; consent_text: string; consent_at: Date | null;
  delivery_state: "collection" | "requested" | "priced" | "confirmed"; delivery_address: string; delivery_paise: number | null; delivery_paid_paise: number;
  /** When the customer said they paid, until staff check it. */
  paid_claim_at: Date | null;
  /** To be returned by UPI after a cancellation. */
  refund_due_paise: number; refunded_paise: number; cancelled_at: Date | null; cancelled_by: "customer" | "shop" | null; cancel_reason: string;
  submitted_at: Date | null; created_at: Date; updated_at: Date; deleted_at: Date | null;
};
export type User = {
  id: string; name: string; mobile: string; email: string; shop_name: string | null;
  role: "customer" | "staff" | "owner"; status: "active" | "blocked"; created_at: Date;
  permissions: string[]; terms_version: string | null;
};
