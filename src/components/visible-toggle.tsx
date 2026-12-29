"use client";
import { useState, useTransition } from "react";
import { setServiceActiveAction } from "@/app/actions";
export function VisibleToggle({ id, name, active }: { id: string; name: string; active: boolean }) {
  const [on, setOn] = useState(active), [error, setError] = useState(""), [busy, start] = useTransition();
  return <><label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5.5 accent-pine" aria-label={`Customers can order ${name}`} checked={on} disabled={busy} onChange={(e) => { const next = e.target.checked; setOn(next); setError(""); start(async () => { const r = await setServiceActiveAction(id, next); if (r.error) { setOn(!next); setError(r.error); } }); }} /><span className="md:sr-only">Visible</span></label>{error && <p role="alert" className="err max-w-56">{error}</p>}</>;
}
