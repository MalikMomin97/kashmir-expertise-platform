"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteServiceAction } from "@/app/actions";

export function ServiceButtons({ id, name }: { id: string; name: string }) {
  const [error, setError] = useState(""), [busy, start] = useTransition();
  const remove = () => {
    if (!window.confirm(`Delete “${name}”? This cannot be undone.`)) return;
    setError("");
    start(async () => { const r = await deleteServiceAction(id); if (r?.error) setError(r.error); });
  };
  return <><div className="flex gap-2"><Link className="btn-quiet" href={`/admin/services/${id}`} aria-label={`Edit ${name}`}>Edit</Link>
    <button type="button" className="btn-quiet text-danger" disabled={busy} onClick={remove} aria-label={`Delete ${name}`}>{busy ? "Deleting…" : "Delete"}</button></div>
    {error && <p role="alert" className="err sm:col-span-full">{error}</p>}</>;
}
