"use client";
import { useTransition } from "react";
import { claimPaidAction } from "@/app/actions";

/** Opens WhatsApp with the message ready, and tells the shop to check the payment at the same moment. */
export function PaidButton({ id, chat }: { id: string; chat: string | null }) {
  const [busy, start] = useTransition(), tell = () => start(() => claimPaidAction(id));
  return chat ? <a className="btn w-full" href={chat} target="_blank" rel="noreferrer" onClick={tell}>I have paid: send screenshot on WhatsApp</a>
    : <button type="button" className="btn w-full" disabled={busy} onClick={tell}>{busy ? "Please wait…" : "I have paid"}</button>;
}
