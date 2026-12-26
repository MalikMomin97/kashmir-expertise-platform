import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Db } from "./db.ts";
import { fail, type Result } from "./auth.ts";

export const MAX_BYTES = 20 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/** The file's real type from its first bytes; the name and declared type are not trusted. */
export function sniff(b: Uint8Array): string | null {
  const a = Buffer.from(b.buffer, b.byteOffset, Math.min(b.byteLength, 16)).toString("latin1");
  if (a.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (a.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (a.startsWith("RIFF") && a.slice(8, 12) === "WEBP") return "image/webp";
  if (a.startsWith("%PDF-")) return "application/pdf";
  return null;
}
const schema = z.object({
  name: z.string().trim().min(1).max(300),
  size: z.number().int().min(1, "This file is empty.").max(MAX_BYTES, "Files can be up to 20 MB."),
  type: z.string().refine((t) => t in EXT, "Only JPG, PNG, WEBP and PDF files are accepted."),
});
export type Stored = { id: string; user_id: string; order_id: string | null; name: string; mime: string; size: number; path: string; status: string };

export async function beginUpload(db: Db, userId: string, raw: unknown): Promise<Result<{ file: Stored }>> {
  const p = schema.safeParse(raw);
  if (!p.success) return fail("file", p.error.issues[0].message);
  const [c] = await db.query("select count(*)::int n from files where user_id=$1 and order_id is null and created_at > now() - interval '1 day'", [userId]);
  if (c.n >= 60) return fail("file", "Too many unfinished uploads today. Submit or save your order first.");
  const id = randomUUID();
  const name = p.data.name.replace(/[\u0000-\u001f\u007f"\\/<>:|?*]/g, "_").slice(-120);
  const [file] = await db.query<Stored>("insert into files(id,user_id,name,mime,size,path) values ($1,$2,$3,$4,$5::int,$6) returning *",
    [id, userId, name, p.data.type, p.data.size, `${userId}/${id}.${EXT[p.data.type]}`]);
  return { ok: true, file };
}
export async function getFile(db: Db, id: string): Promise<Stored | null> {
  if (!z.uuid().safeParse(id).success) return null;
  return (await db.query<Stored>("select * from files where id=$1", [id]))[0] ?? null;
}
/** Called with what storage actually holds. */
export async function finishUpload(db: Db, f: Stored, head: Uint8Array, size: number): Promise<Result> {
  if (size > MAX_BYTES || size < 1) return fail("file", "Files can be up to 20 MB.");
  if (sniff(head) !== f.mime) return fail("file", "This file is not a valid JPG, PNG, WEBP or PDF.");
  await db.query("update files set status='ready', size=$2::int where id=$1 and status='pending'", [f.id, size]);
  return { ok: true };
}
