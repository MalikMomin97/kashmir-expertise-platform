"use client";
import { useEffect } from "react";
import { openedAction } from "@/app/actions";

/** Records that this staff member opened the order. Runs in the browser, so a page that is only loaded ahead does not count. */
export function MarkOpened({ orderId }: { orderId: string }) {
  useEffect(() => { openedAction(orderId).catch(() => {}); }, [orderId]);
  return null;
}
