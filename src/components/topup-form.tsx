"use client";
import { useActionState, useState } from "react";
import { topupAction } from "@/app/actions";
export function TopupForm({ order, start, choices, hint }: { order: string; start: string; choices: number[]; hint: string }) {
  const [state, run, busy] = useActionState(topupAction, {}), [amount, setAmount] = useState(start), error = state.errors?.amount;
  const shown = /^\d+(\.\d{1,2})?$/.test(amount.trim()) && Number(amount) > 0 ? ` ₹${Number(amount).toLocaleString("en-IN")}` : " money";
  return <form action={run} noValidate className="space-y-4"><input type="hidden" name="order" value={order} />
    {state.errors?.form && <p role="alert" className="rounded-xl bg-red-50 p-3 text-danger">{state.errors.form}</p>}
    <div className="flex gap-2">{choices.map((c) => <button key={c} type="button" className="btn-quiet flex-1 !px-2" aria-pressed={amount === String(c)} onClick={() => setAmount(String(c))}>₹{c.toLocaleString("en-IN")}</button>)}</div>
    <div><label className="label" htmlFor="amount">Amount (₹)</label><input id="amount" name="amount" inputMode="decimal" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!error} aria-describedby="amount-note" /><p id="amount-note" className={error ? "err" : "mt-1 text-sm text-mute"}>{error ?? hint}</p></div>
    <button className="btn btn-gold w-full" disabled={busy}>{busy ? "Please wait…" : `Add${shown}`}</button></form>;
}
