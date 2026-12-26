"use client";
import Link from "next/link";
import { useActionState } from "react";
import { quoteAnswerAction } from "@/app/actions";
import { rupees } from "@/lib/core/pricing";
export function QuoteCard({ orderId, quote, balance }: { orderId: string; quote: { id: string; price: string; note: string; until: string }; balance: string }) {
  const [state, run, busy] = useActionState(quoteAnswerAction, {});
  const short = Number(state.values?.short ?? 0);
  return <section className="card mb-5"><h2>Your quote</h2><p className="mt-1 text-3xl font-semibold tabular-nums">{quote.price}</p>{quote.note && <p className="mt-2 whitespace-pre-line break-words">{quote.note}</p>}
    <p className="mt-2 text-mute">Valid until {quote.until}. Accepting takes this amount from your wallet, which has {balance}.</p>
    {state.errors && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-danger">{state.errors.form}{short > 0 && <> <Link className="underline" href={`/wallet?add=${short}&order=${orderId}`}>Add {rupees(short)}</Link></>}</p>}
    <form action={run} className="mt-4 flex flex-wrap gap-2"><input type="hidden" name="orderId" value={orderId} /><input type="hidden" name="quoteId" value={quote.id} />
      <button className="btn" name="answer" value="accept" disabled={busy}>{busy ? "Please wait…" : "Accept and pay"}</button><button className="btn-quiet" name="answer" value="decline" disabled={busy}>Decline</button></form></section>;
}
