"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { saveServiceAction } from "@/app/actions";
import { SECTIONS, type Field, type Pricing, type Section, type Service } from "@/lib/core/types";

type Opt = { label: string; add: string };
type F = Omit<Field, "options"> & { options: Opt[] };
const show = (p: number) => String(p / 100);
const paise = (r: string) => (r.trim() === "" || !Number.isFinite(Number(r)) ? null : Math.round(Number(r) * 100));

export function ServiceEditor({ service: s, categories, back }: { service: Service | null; categories: string[]; back: string }) {
  const [v, setV] = useState({ name: s?.name ?? "", code: s?.code ?? "", section: s?.section ?? "Printing Service" as Section, category: s?.category ?? "", description: s?.description ?? "", active: s?.active ?? true, sort: String(s?.sort ?? 100), consent_text: s?.consent_text ?? "", approval_ref: s?.approval_ref ?? "",
    mode: s?.pricing.mode ?? "fixed" as Pricing["mode"], base: s && s.pricing.mode !== "quote" ? show(s.pricing.basePaise) : "", min: s ? show(s.pricing.minPaise) : "0", unitLabel: s?.pricing.unitLabel ?? "piece", maxQuantity: String(s?.pricing.maxQuantity ?? 100) });
  const [fields, setFields] = useState<F[]>(s?.fields.map((f) => ({ ...f, options: f.options.map((o) => ({ label: o.label, add: show(o.addPaise) })) })) ?? []);
  const [docs, setDocs] = useState(s?.documents ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, start] = useTransition();
  const set = (o: Partial<typeof v>) => setV({ ...v, ...o });
  const edit = (i: number, o: Partial<F>) => setFields(fields.map((f, j) => (j === i ? { ...f, ...o } : f)));
  const quote = v.mode === "quote";
  const save = () => start(async () => {
    const r = await saveServiceAction(s?.id ?? null, {
      name: v.name, code: v.code, section: v.section, category: v.category, description: v.description, active: v.active, sort: Number(v.sort), documents: docs, consent_text: v.consent_text, approval_ref: v.approval_ref,
      pricing: { mode: v.mode, basePaise: quote ? 0 : paise(v.base), minPaise: quote ? 0 : paise(v.min), unitLabel: v.unitLabel, maxQuantity: Number(v.maxQuantity) || null },
      fields: fields.map((f) => ({ ...f, options: f.type === "select" ? f.options.map((o) => ({ label: o.label, addPaise: quote ? 0 : paise(o.add) })) : [] })),
    }, back);
    if (r?.errors) setErrors(r.errors);
  });
  const text = (key: keyof typeof v & string, label: string, errKey: string = key, mode?: "decimal" | "numeric") => <div><label className="label" htmlFor={key}>{label}</label>
    <input id={key} className="input" inputMode={mode} value={String(v[key])} aria-invalid={!!errors[errKey]} onChange={(e) => set({ [key]: e.target.value })} />{errors[errKey] && <p className="err">{errors[errKey]}</p>}</div>;

  return <form noValidate onSubmit={(e) => { e.preventDefault(); setErrors({}); save(); }} className="space-y-5">
    <section className="card grid gap-4 sm:grid-cols-2">
      {text("name", "Service name")}
      {text("code", "Service ID (optional)")}
      <div><label className="label" htmlFor="section">Group customers see it in</label><select id="section" className="input" value={v.section} onChange={(e) => set({ section: e.target.value as Section })}>{SECTIONS.map((g) => <option key={g}>{g}</option>)}</select></div>
      <div><label className="label" htmlFor="category">Category</label><input id="category" className="input" list="categories" value={v.category} aria-invalid={!!errors.category} onChange={(e) => set({ category: e.target.value })} /><datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>{errors.category ? <p className="err">{errors.category}</p> : <p className="mt-1 text-sm text-mute">Pick one you already use, or type a new name.</p>}</div>
      <div className="sm:col-span-2">{text("description", "Short description")}</div>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-gold" checked={v.active} onChange={(e) => set({ active: e.target.checked })} />Customers can order this</label>
      {text("sort", "Position in list (lower comes first)", "sort", "numeric")}
    </section>
    <section className="card grid gap-4 sm:grid-cols-2"><h2 className="sm:col-span-2">Price</h2>
      <div><label className="label" htmlFor="basePaise">{v.mode === "area" ? "Amount per square foot (₹)" : "Amount, fee + charges (₹)"}</label>
        <input id="basePaise" className="input" inputMode="decimal" value={v.base} aria-invalid={!!errors.basePaise} onChange={(e) => set({ base: e.target.value, mode: quote && e.target.value.trim() ? "fixed" : v.mode })} />
        {errors.basePaise ? <p className="err">{errors.basePaise}</p> : quote && <p className="mt-1 text-sm text-mute">No amount yet, so customers ask for a price. Type one to show it to them.</p>}</div>
      <div><label className="label" htmlFor="mode">How it is priced</label><select id="mode" className="input" value={v.mode} onChange={(e) => set({ mode: e.target.value as Pricing["mode"], base: e.target.value === "quote" ? "" : v.base })}><option value="fixed">Fixed amount</option><option value="area">By size, per square foot</option><option value="quote">No amount, customer asks for a price</option></select></div>
      {text("unitLabel", "One unit is a")}
      {!quote && text("min", "Smallest order charge (₹)", "minPaise", "decimal")}
      {text("maxQuantity", "Largest quantity online", "maxQuantity", "numeric")}
    </section>
    <section className="card"><h2>Options</h2><p className="mb-4 text-mute">What the customer chooses or types.{!quote && " Extra amounts are added to the unit price."}</p>
      <div className="space-y-4">{fields.map((f, i) => <fieldset key={f.key} className="rounded-lg border border-line p-4"><legend className="px-1 font-medium">{f.label || "New option"}</legend>
        <div className="flex flex-wrap items-end gap-3"><div className="min-w-0 flex-1 basis-48"><label className="label" htmlFor={`l${i}`}>Name</label><input id={`l${i}`} className="input" value={f.label} onChange={(e) => edit(i, { label: e.target.value })} /></div>
          <div><label className="label" htmlFor={`t${i}`}>Type</label><select id={`t${i}`} className="input" value={f.type} onChange={(e) => edit(i, { type: e.target.value as Field["type"], options: f.options.length ? f.options : [{ label: "", add: "0" }] })}><option value="select">Choose from list</option><option value="text">Customer types</option></select></div>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-gold" checked={f.required} onChange={(e) => edit(i, { required: e.target.checked })} />Required</label>
          <button type="button" className="min-h-11 px-2 text-danger underline" onClick={() => setFields(fields.filter((_, j) => j !== i))}>Remove option</button></div>
        {f.type === "select" && <div className="mt-4 space-y-2">{f.options.map((o, k) => { const eo = (x: Partial<Opt>) => edit(i, { options: f.options.map((y, m) => (m === k ? { ...y, ...x } : y)) });
          return <div key={k} className="flex flex-wrap items-center gap-2"><input className="input min-w-0 flex-1 basis-40" aria-label={`Choice ${k + 1}`} placeholder="Choice" value={o.label} onChange={(e) => eo({ label: e.target.value })} />
            {!quote && <label className="flex items-center gap-2">+ ₹<input className="input w-24" inputMode="decimal" aria-label={`Extra price for choice ${k + 1}`} value={o.add} onChange={(e) => eo({ add: e.target.value })} /></label>}
            <button type="button" className="min-h-11 px-2 text-danger underline" aria-label={`Remove choice ${k + 1}`} onClick={() => edit(i, { options: f.options.filter((_, m) => m !== k) })}>Remove</button></div>; })}
          <button type="button" className="btn-quiet" onClick={() => edit(i, { options: [...f.options, { label: "", add: "0" }] })}>Add choice</button></div>}
      </fieldset>)}</div>
      <button type="button" className="btn-quiet mt-4" onClick={() => setFields([...fields, { key: `o${Date.now().toString(36)}`, label: "", type: "select", required: true, options: [{ label: "", add: "0" }] }])}>Add option</button>
    </section>
    <section className="card"><h2>Documents and approval</h2><p className="mb-4 text-mute">Only for services where the customer must upload papers, such as an ID. Documents are private and are deleted automatically after the order is finished.</p>
      <div className="space-y-2">{docs.map((d, i) => <div key={d.key} className="flex flex-wrap items-center gap-3"><input className="input min-w-0 flex-1 basis-48" aria-label={`Document ${i + 1}`} value={d.label} onChange={(e) => setDocs(docs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-gold" checked={d.required} onChange={(e) => setDocs(docs.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)))} />Required</label>
        <button type="button" className="min-h-11 px-2 text-danger underline" onClick={() => setDocs(docs.filter((_, j) => j !== i))}>Remove</button></div>)}</div>
      <button type="button" className="btn-quiet my-4" onClick={() => setDocs([...docs, { key: `d${Date.now().toString(36)}`, label: "", required: true }])}>Add document</button>
      {docs.length > 0 && <div className="space-y-4"><div><label className="label" htmlFor="consent_text">Consent the customer must tick</label><textarea id="consent_text" rows={3} className="input" value={v.consent_text} onChange={(e) => set({ consent_text: e.target.value })} />{errors.consent_text && <p className="err">{errors.consent_text}</p>}</div>
        <div>{text("approval_ref", "Approval: who, reference and date")}<p className="mt-1 text-sm text-mute">Needed before this service can be switched on.</p></div></div>}</section>
    {Object.keys(errors).length > 0 && <p role="alert" className="rounded-lg bg-red-50 p-3 text-danger">{Object.values(errors)[0]}</p>}
    <div className="flex gap-2"><button className="btn" disabled={busy}>{busy ? "Saving…" : "Save service"}</button><Link className="btn-quiet" href={`/admin/services${back && `?${back}`}`}>Cancel</Link></div>
  </form>;
}
