"use client";
import { useRef, useState } from "react";
import type { FileRow } from "@/lib/core/types";
import { shrinkPhoto } from "@/lib/shrink";
import { fileSize } from "@/lib/format";

async function send(f: File): Promise<FileRow> {
  const post = async (url: string, body?: unknown) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    return j;
  };
  const b = await post("/api/uploads", { name: f.name, size: f.size, type: f.type });
  const put = await fetch(b.url, { method: "PUT", headers: { "Content-Type": f.type, "Cache-Control": "max-age=86400" }, body: f });
  if (!put.ok) throw new Error("The upload did not finish. Please try again.");
  return post(`/api/uploads/${b.id}`);
}
export function Uploader({ id, label, optional, files, onChange, max, onBusy, error, shrink }: { id: string; label: string; optional?: boolean; files: FileRow[]; onChange: (f: FileRow[]) => void; max: number; onBusy: (d: 1 | -1) => void; error?: string; shrink?: boolean }) {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), picker = useRef<HTMLInputElement>(null);
  async function add(list: FileList | null) {
    const picked = [...(list ?? [])];
    if (picker.current) picker.current.value = "";
    setProblem("");
    if (!picked.length) return;
    if (max > 1 && files.length + picked.length > max) return setProblem(`Attach up to ${max} files.`);
    let now = max === 1 ? [] : files;
    setBusy(true); onBusy(1);
    for (const f of picked.slice(0, max)) try { now = [...now, await send(shrink ? await shrinkPhoto(f) : f)]; onChange(now); } catch (e) { setProblem(`${f.name}: ${e instanceof Error && e.message ? e.message : "Upload failed. Please try again."}`); }
    setBusy(false); onBusy(-1);
  }
  const shown = problem || error;
  return <div><label className="label" htmlFor={id}>{label}{optional && <span className="font-normal text-mute"> (optional)</span>}</label>
    <input ref={picker} id={id} type="file" multiple={max > 1} disabled={busy} accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => add(e.target.files)} aria-invalid={!!shown} aria-describedby={shown ? `${id}-e` : undefined}
      className="block w-full cursor-pointer rounded-xl border-2 border-dashed border-gold bg-tint p-5 text-mute transition-colors hover:bg-butter file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-line file:bg-white file:px-4 file:font-semibold file:text-ink" />
    <p className="mt-1 text-sm text-mute" aria-live="polite">{busy ? "Uploading…" : "JPG, PNG, WEBP or PDF, up to 20 MB."}</p>{shown && <p role="alert" id={`${id}-e`} className="err">{shown}</p>}
    <ul>{files.map((f) => <li key={f.id} className="flex items-center justify-between gap-3 border-t border-line first:border-0"><span className="min-w-0 break-all">{f.name} <span className="text-sm text-mute">{fileSize(f.size)}</span></span>
      <button type="button" className="min-h-11 px-2 text-danger underline" aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((x) => x.id !== f.id))}>Remove</button></li>)}</ul></div>;
}
