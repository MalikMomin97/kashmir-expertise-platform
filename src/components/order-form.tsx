"use client";
import { useState, useTransition } from "react";
import { ServiceArt } from "./service-art";
import { Uploader } from "./uploader";
import { saveOrderAction } from "@/app/actions";
import { priceLines, priceOrder, rupees } from "@/lib/core/pricing";
import type { FileRow, OrderInput, Service } from "@/lib/core/types";

const n = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));
const s = (v: number | null | undefined) => (v == null ? "" : String(v));

export function OrderForm({ service, draft, newId, balance }: {
  service: Pick<Service, "id" | "name" | "category" | "pricing" | "fields" | "documents" | "consent_text">; newId: string; balance: number;
  draft: { id: string; input: OrderInput; notes: string; files: FileRow[] } | null;
}) {
  const [id] = useState(draft?.id ?? newId);
  const [qty, setQty] = useState(draft ? s(draft.input.quantity) : "1");
  const [width, setWidth] = useState(s(draft?.input.width));
  const [height, setHeight] = useState(s(draft?.input.height));
  const [options, setOptions] = useState<Record<string, string>>(() => Object.fromEntries(service.fields.map((f) =>
    [f.key, draft?.input.options[f.key] ?? (!draft && f.type === "select" ? f.options[0]?.label ?? "" : "")])));
  const [notes, setNotes] = useState(draft?.notes ?? "");
  const [files, setFiles] = useState<FileRow[]>(draft?.files.filter((f) => !f.doc_key) ?? []);
  const [uploading, setUploading] = useState(0);
  const [docs, setDocs] = useState<Record<string, FileRow | undefined>>(() => Object.fromEntries((draft?.files ?? []).filter((f) => f.doc_key).map((f) => [f.doc_key!, f])));
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, start] = useTransition();

  const quote = service.pricing.mode === "quote";
  const input: OrderInput = { quantity: n(qty), width: n(width), height: n(height), options };
  const priced = priceOrder(service, input);

  const lines = priceLines(service, input, priced.paise);
  const step = (d: 1 | -1) => setQty(String(Math.min(service.pricing.maxQuantity, Math.max(1, Math.floor(n(qty) ?? 0) + d))));
  const w = n(width), h = n(height), sized = service.pricing.mode === "area" && !!w && !!h && w > 0 && h > 0;
  const onBusy = (d: 1 | -1) => setUploading((x) => x + d);
  function save(submit: boolean) {
    const wrong = { ...priced.errors };
    for (const d of service.documents) if (d.required && !docs[d.key]) wrong[`doc-${d.key}`] = "Please add this document.";
    if (service.consent_text && !consent) wrong.consent = "Please confirm this to continue.";
    if (submit && Object.keys(wrong).length) {
      setErrors(wrong);
      document.getElementById(`f-${Object.keys(wrong)[0]}`)?.focus();
      return;
    }
    setErrors({});
    start(async () => {
      const r = await saveOrderAction({ id, serviceId: service.id, notes, input, fileIds: files.map((f) => f.id), consent, docs: Object.fromEntries(Object.entries(docs).filter((e) => e[1]).map(([k, f]) => [k, f!.id])), expectedPaise: priced.paise }, submit);
      if (r?.errors) setErrors(r.errors);
    });
  }
  const field = (key: string, label: string, required: boolean, el: (p: object) => React.ReactNode) => <div key={key}>
    <label className="label" htmlFor={`f-${key}`}>{label}{!required && <span className="font-normal text-mute"> (optional)</span>}</label>
    {el({ id: `f-${key}`, className: "input", "aria-invalid": !!errors[key], "aria-describedby": errors[key] ? `e-${key}` : undefined })}
    {errors[key] && <p className="err" id={`e-${key}`}>{errors[key]}</p>}</div>;

  return <form onSubmit={(e) => { e.preventDefault(); save(true); }} noValidate className="grid items-start gap-5 pb-20 lg:grid-cols-[1.5fr_1fr] lg:pb-0 xl:grid-cols-[1fr_1.35fr_1fr]">
    <div className="slot hidden self-start xl:block">{sized ? <div className="grid aspect-[4/3] place-items-center p-6" aria-hidden><div className="grid place-items-center overflow-hidden rounded-sm bg-white text-center font-semibold shadow-xl transition-all duration-300" style={{ width: `${Math.min(220, 140 * (w / h))}px`, height: `${Math.min(140, 220 * (h / w))}px` }}>{Math.min(220, 140 * (w / h)) > 80 && Math.min(140, 220 * (h / w)) > 26 && `${w} × ${h} ft`}</div></div> : <ServiceArt name={service.name} category={service.category} />}</div>
    <div className="space-y-5">
      {service.pricing.mode === "area" && <div className="grid grid-cols-2 gap-4">
        {field("width", "Width (feet)", true, (p) => <input {...p} inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} />)}
        {field("height", "Height (feet)", true, (p) => <input {...p} inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />)}</div>}
      {service.fields.map((f) => f.type === "select" && f.required && f.options.length <= 6 ? <fieldset key={f.key} aria-describedby={errors[f.key] ? `e-${f.key}` : undefined}><legend className="label">{f.label}</legend>
        <div className="flex flex-wrap gap-2">{f.options.map((o, i) => <label key={o.label} className="choice"><input type="radio" id={i ? undefined : `f-${f.key}`} name={f.key} className="sr-only" checked={options[f.key] === o.label} onChange={() => setOptions({ ...options, [f.key]: o.label })} />
          <span>{o.label}</span>{!quote && o.addPaise > 0 && <small>+{rupees(o.addPaise)}{service.pricing.mode === "area" && "/sq ft"}</small>}</label>)}</div>
        {errors[f.key] && <p className="err" id={`e-${f.key}`}>{errors[f.key]}</p>}</fieldset> : field(f.key, f.label, f.required, (p) => {
        const set = (v: string) => setOptions({ ...options, [f.key]: v });
        return f.type === "text" ? <input {...p} maxLength={300} value={options[f.key]} onChange={(e) => set(e.target.value)} />
          : <select {...p} value={options[f.key]} onChange={(e) => set(e.target.value)}><option value="">Choose…</option>{f.options.map((o) =>
            <option key={o.label} value={o.label}>{o.label}{!quote && o.addPaise ? ` (+${rupees(o.addPaise)}${service.pricing.mode === "area" ? "/sq ft" : ""})` : ""}</option>)}</select>;
      }))}
      {service.pricing.maxQuantity !== 1 && field("quantity", `Quantity (${service.pricing.unitLabel})`, true, (p) => <div className="flex max-w-60 gap-2"><button type="button" className="btn-quiet !px-3.5" aria-label="One less" disabled={(n(qty) ?? 1) <= 1} onClick={() => step(-1)}><span aria-hidden className="text-xl leading-none">−</span></button>
        <input {...p} className="input text-center font-semibold" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /><button type="button" className="btn-quiet !px-3.5" aria-label="One more" disabled={(n(qty) ?? 0) >= service.pricing.maxQuantity} onClick={() => step(1)}><span aria-hidden className="text-xl leading-none">+</span></button></div>)}
      {field("notes", "Notes", false, (p) => <textarea {...p} rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />)}
      {service.documents.length > 0 && <fieldset className="space-y-5 border-t border-line pt-5"><legend className="sr-only">Documents</legend>{service.documents.map((d) =>
        <Uploader key={d.key} id={`f-doc-${d.key}`} label={d.label} optional={!d.required} max={1} files={docs[d.key] ? [docs[d.key]!] : []} onChange={(f) => setDocs((x) => ({ ...x, [d.key]: f[0] }))} onBusy={onBusy} error={errors[`doc-${d.key}`]} />)}</fieldset>}
      <Uploader id="f-files" label={service.documents.length ? "Other files" : "Files"} optional max={10} files={files} onChange={setFiles} onBusy={onBusy} />
      {service.consent_text && <div className="border-t border-line pt-4"><label className="flex gap-3"><input id="f-consent" type="checkbox" className="mt-1 size-5 shrink-0 accent-gold" checked={consent} onChange={(e) => setConsent(e.target.checked)} aria-invalid={!!errors.consent} /><span>{service.consent_text}</span></label>{errors.consent && <p className="err">{errors.consent}</p>}</div>}
    </div>
    <aside className="on-navy rounded-xl bg-navy p-5 sm:p-6 lg:sticky lg:top-7">
      <h2>{quote ? "Price on request" : "Your order"}</h2>
      {!quote && lines.length > 1 && <dl className="mt-2 divide-y divide-line border-b border-line">{lines.map((l) => <div key={l.label} className="flex justify-between gap-3 py-2"><dt>{l.label}</dt><dd className="whitespace-nowrap font-semibold tabular-nums">{l.paise ? rupees(l.paise) : "Included"}</dd></div>)}</dl>}
      <p aria-live="polite" className={quote || priced.paise === null ? "mt-1 text-mute" : "num mt-2 text-[2.5rem]"}>
        {quote ? "Send us the details and we will reply with a price." : priced.paise === null ? "Complete the options to see the price." : <span key={priced.paise} className="pop inline-block">{rupees(priced.paise)}</span>}</p>
      {!quote && <p className="mt-1 text-sm text-mute">Paid from your wallet when you submit. Balance: {rupees(balance)}.{priced.paise !== null && priced.paise > balance && <span className="block text-danger">You need {rupees(priced.paise - balance)} more. We will keep your order as a draft while you add it.</span>}</p>}
      {(errors.form || Object.keys(errors).length > 0) && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-danger">{errors.form ?? "Please check the marked fields."}</p>}
      <div className="mt-5 space-y-2"><button className="btn w-full max-lg:!hidden" disabled={busy || uploading > 0}>{busy ? "Please wait…" : quote ? "Request a quote" : "Pay and submit"}</button>
        <button type="button" className="btn-quiet w-full" disabled={busy || uploading > 0} onClick={() => save(false)}>Save as draft</button></div></aside>
    <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-4 border-t border-line bg-white px-4 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))] lg:hidden"><span><span className="num block text-[1.75rem]">{quote ? "Quote" : priced.paise === null ? "—" : rupees(priced.paise)}</span><span className="text-sm text-mute">Wallet {rupees(balance)}</span></span><button className="btn" disabled={busy || uploading > 0}>{busy ? "Please wait…" : quote ? "Request a quote" : "Pay from wallet"}</button></div>
  </form>;
}
