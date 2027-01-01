import "server-only";
import { mkdir, open, rm, stat, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "./core/data-dir";
import { createClient } from "@supabase/supabase-js";

/** Hosted: private Supabase bucket, with uploads going straight from the browser. Local: .data/files. */
const remote = () => {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, SUPABASE_BUCKET: bucket = "order-files" } = process.env;
  if (url && key) return createClient(url, key, { auth: { persistSession: false } }).storage.from(bucket);
  if (process.env.VERCEL) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are required when hosted.");
  return null;
};
const local = (p: string) => dataDir("files", p);
const must = <T,>(r: { data: T | null; error: Error | null }) => { if (r.error || r.data === null) throw r.error ?? new Error("Storage error"); return r.data; };

export async function uploadUrl(id: string, p: string) {
  const r = remote();
  return r ? must(await r.createSignedUploadUrl(p)).signedUrl : `/api/uploads/${id}`;
}
export async function saveLocal(p: string, data: Uint8Array) {
  if (remote()) throw new Error("Uploads go straight to storage when hosted.");
  await mkdir(path.dirname(local(p)), { recursive: true });
  await writeFile(local(p), data);
}
/** First bytes and true size, or null when nothing was uploaded. */
export async function inspect(p: string): Promise<{ head: Uint8Array; size: number } | null> {
  const r = remote();
  if (r) {
    const link = await r.createSignedUrl(p, 60);
    if (link.error) return null;
    const res = await fetch(link.data.signedUrl, { headers: { Range: "bytes=0-15" }, cache: "no-store" });
    if (!res.ok || !res.body) return null;
    const total = res.status === 206 ? Number(res.headers.get("content-range")?.split("/")[1]) : Number(res.headers.get("content-length"));
    if (res.status === 206) return total ? { head: new Uint8Array(await res.arrayBuffer()), size: total } : null;
    const reader = res.body.getReader();
    const first = await reader.read();
    reader.cancel().catch(() => {}); // not awaited: Next's fetch can leave this waiting for a long time
    return first.value && total ? { head: first.value.slice(0, 16), size: total } : null;
  }
  try {
    const { size } = await stat(local(p));
    const f = await open(local(p));
    try { const b = Buffer.alloc(16); const { bytesRead } = await f.read(b, 0, 16, 0); return { head: b.subarray(0, bytesRead), size }; } finally { await f.close(); }
  } catch { return null; }
}
export async function remove(p: string) {
  const r = remote();
  if (r) await r.remove([p]); else await rm(local(p), { force: true });
}
export const DAY = 86400;
/** A link to look at a picture on the page. It lasts a little longer than the day the browser remembers it. */
export async function viewUrl(p: string) {
  const r = remote();
  return r ? must(await r.createSignedUrl(p, DAY + 600)).signedUrl : null;
}
export async function download(p: string, name: string): Promise<{ url: string } | { data: Buffer }> {
  const r = remote();
  return r ? { url: must(await r.createSignedUrl(p, 60, { download: name })).signedUrl } : { data: await readFile(local(p)) };
}
