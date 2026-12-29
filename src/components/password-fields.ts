import { PASSWORD_HINT } from "@/lib/core/auth";
import type { FieldDef } from "./form";
export const PASSWORD_FIELDS: FieldDef[] = [
  { name: "current", label: "Current password", type: "password", autoComplete: "current-password" },
  { name: "password", label: "New password", type: "password", autoComplete: "new-password", hint: PASSWORD_HINT },
  { name: "confirm", label: "Confirm new password", type: "password", autoComplete: "new-password" }];
