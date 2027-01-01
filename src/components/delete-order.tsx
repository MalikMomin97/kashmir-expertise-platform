"use client";
import { useState, useTransition } from "react";
import { deleteOrderAction } from "@/app/actions";

export function DeleteOrder({ id, name, paid }: { id: string; name: string; paid: boolean }) {
  const [error, setError] = useState(""), [busy, start] = useTransition();
  const remove = () => {
    if (!window.confirm(`Delete ${name}? Its files and messages are deleted too${paid ? ". The payment records and invoices are kept for your accounts" : ""}. This cannot be undone.`)) return;
    setError("");
    start(async () => { const r = await deleteOrderAction(id); if (r?.error) setError(r.error); });
  };
  return <section className="card"><h2>Delete this order</h2><p className="mb-4 mt-1 text-mute">{paid ? "Removes the order, its files and messages. The payment records and invoices are kept for your accounts." : "Removes the order, its files and messages completely."} The customer will no longer see it.</p>
    <button type="button" className="btn-quiet text-danger" disabled={busy} onClick={remove}>{busy ? "Deleting…" : "Delete order"}</button>{error && <p role="alert" className="err mt-2">{error}</p>}</section>;
}
