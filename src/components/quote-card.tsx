"use client";
import { useActionState } from "react";
import { quoteAnswerAction } from "@/app/actions";
export function QuoteCard({ orderId, quote }: { orderId: string; quote: { id: string; price: string; note: string; until: string } }) {
  const [state, run, busy] = useActionState(quoteAnswerAction, {});
  return <section className="card mb-5"><h2>Your quote</h2><p className="mt-1 num text-[2.5rem]">{quote.price}</p>{quote.note && <p className="mt-2 whitespace-pre-line break-words">{quote.note}</p>}
    <p className="mt-2 text-mute">Valid until {quote.until}. After you accept, pay with the UPI scanner on this page.</p>
    {state.errors && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-danger">{state.errors.form}</p>}
    <form action={run} className="mt-4 flex flex-wrap gap-2"><input type="hidden" name="orderId" value={orderId} /><input type="hidden" name="quoteId" value={quote.id} />
      <button className="btn" name="answer" value="accept" disabled={busy}>{busy ? "Please wait…" : "Accept this price"}</button><button className="btn-quiet" name="answer" value="decline" disabled={busy}>Decline</button></form></section>;
}
