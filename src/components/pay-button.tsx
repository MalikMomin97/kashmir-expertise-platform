"use client";
import Script from "next/script";
import { useState } from "react";
type Checkout = new (o: object) => { open(): void };
export function PayButton({ id, keyId, orderId, amount, user, back }: { id: string; keyId: string; orderId: string; amount: number; user: { name: string; email: string; contact: string }; back: string }) {
  const [ready, setReady] = useState(false), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true); setNote("Checking your payment…");
    for (let i = 0; i < 6; i++) {
      try { const r = await fetch("/api/razorpay/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }); if (r.ok && (await r.json()).status === "paid") return window.location.assign(back); } catch { /* try again */ }
      await new Promise((r) => setTimeout(r, 2500));
    }
    setBusy(false); setNote("Your payment is still being confirmed. If money left your account, it will be added to your wallet once it is confirmed. Please do not pay again.");
  }
  const open = () => { setNote(""); new (window as unknown as { Razorpay: Checkout }).Razorpay({ key: keyId, order_id: orderId, amount, currency: "INR", name: "Kashmir Expertise", description: "Add money to wallet", prefill: user, theme: { color: "#14533c" }, handler: confirm }).open(); };
  return <><Script src="https://checkout.razorpay.com/v1/checkout.js" onReady={() => setReady(true)} onError={() => setNote("The payment window could not load. Check your connection and reload this page.")} />
    <button className="btn" disabled={!ready || busy} onClick={open}>Pay now</button><p role="status" className="mt-3">{note}</p></>;
}
