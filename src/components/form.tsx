"use client";
import { useActionState, useEffect, useState } from "react";
import type { FormState } from "@/app/actions";
import type { FileRow } from "@/lib/core/types";
import { Uploader } from "./uploader";

export type FieldDef = { name: string; label: React.ReactNode; type?: string; autoComplete?: string; optional?: boolean; hint?: string; value?: string; inputMode?: "tel" | "email" | "decimal" | "numeric"; options?: [string, string][]; rows?: number };
/** `prefix` keeps ids unique when a page has several forms. `buttons` replaces the single submit button. */
export function ActionForm({ action, fields = [], submit, hidden, danger, quiet, prefix = "", upload, buttons, children }: {
  action: (s: FormState, f: FormData) => Promise<FormState>; fields?: FieldDef[]; submit?: string; hidden?: Record<string, string>; danger?: boolean; quiet?: boolean; prefix?: string;
  upload?: { label: string; max: number; optional?: boolean; shrink?: boolean }; buttons?: { name: string; value: string; label: string; quiet?: boolean }[]; children?: React.ReactNode;
}) {
  const [state, run, busy] = useActionState(action, {});
  const [files, setFiles] = useState<FileRow[]>([]), [uploading, setUploading] = useState(0);
  useEffect(() => { if (state.message) setFiles([]); }, [state]);
  const off = busy || uploading > 0;
  return (
    <form action={run} className="space-y-4" noValidate>
      {state.message && <p role="status" className="break-words rounded-lg bg-tint p-3">{state.message}</p>}
      {state.errors?.form && <p role="alert" className="rounded-lg bg-red-50 p-3 text-danger">{state.errors.form}</p>}
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {fields.map((f) => {
        const err = state.errors?.[f.name], id = prefix + f.name, last = state.values?.[f.name];
        const p = { id, name: f.name, "aria-invalid": !!err, "aria-describedby": err ? `${id}-e` : undefined };
        const note = <>{f.hint && !err && <p className="mt-1 text-sm text-mute">{f.hint}</p>}{err && <p id={`${id}-e`} className="err">{err}</p>}</>;
        if (f.type === "checkbox") return <div key={f.name}><label className="flex min-h-11 items-center gap-3"><input {...p} type="checkbox" className="size-5 shrink-0 accent-gold" defaultChecked={(state.values ? last : f.value) === "on"} /><span>{f.label}</span></label>{note}</div>;
        return <div key={f.name}>
          <label className="label" htmlFor={id}>{f.label}{f.optional && <span className="font-normal text-mute"> (optional)</span>}</label>
          {f.options ? <select {...p} className="input" defaultValue={last ?? f.value} key={last ?? f.value}>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            : f.rows ? <textarea {...p} rows={f.rows} className="input" defaultValue={last ?? f.value ?? ""} />
            : <input {...p} type={f.type ?? "text"} autoComplete={f.autoComplete} inputMode={f.inputMode} className="input" defaultValue={last ?? f.value ?? ""} />}
          {note}
        </div>;
      })}
      {children}
      {upload && <><Uploader id={`${prefix}files`} label={upload.label} optional={upload.optional} max={upload.max} shrink={upload.shrink} files={files} onChange={setFiles} onBusy={(d) => setUploading((x) => x + d)} error={state.errors?.files} />
        <input type="hidden" name="files" value={JSON.stringify(files.map((f) => f.id))} /></>}
      <div className="flex flex-wrap gap-2">{buttons ? buttons.map((b) => <button key={b.value} name={b.name} value={b.value} disabled={off} className={b.quiet ? "btn-quiet" : "btn"}>{b.label}</button>)
        : <button className={danger ? "btn-quiet w-full text-danger sm:w-auto" : quiet ? "btn-quiet" : "btn w-full sm:w-auto"} disabled={off}>{busy ? "Please wait…" : submit}</button>}</div>
    </form>
  );
}
