import { currentUser, getDb } from "@/lib/server";
import { finishUpload, getFile, MAX_BYTES } from "@/lib/core/files";
import { inspect, remove, saveLocal } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string }> };
async function pending(ctx: Ctx) {
  const u = await currentUser();
  const f = u ? await getFile(await getDb(), (await ctx.params).id) : null;
  return f && f.user_id === u!.id && f.status === "pending" ? f : null;
}
const missing = () => Response.json({ error: "This upload could not be found." }, { status: 404 });

/** Local storage only; hosted uploads go straight to the bucket. */
export async function PUT(req: Request, ctx: Ctx) {
  const f = await pending(ctx);
  if (!f || process.env.VERCEL || process.env.SUPABASE_URL) return missing();
  if (Number(req.headers.get("content-length") ?? Infinity) > MAX_BYTES) return Response.json({ error: "Files can be up to 20 MB." }, { status: 413 });
  await saveLocal(f.path, new Uint8Array(await req.arrayBuffer()));
  return new Response(null, { status: 204 });
}
/** Checks what actually arrived before the file can be used. */
export async function POST(_: Request, ctx: Ctx) {
  const f = await pending(ctx);
  if (!f) return missing();
  const got = await inspect(f.path);
  if (!got) return Response.json({ error: "The upload did not finish. Please try again." }, { status: 400 });
  const r = await finishUpload(await getDb(), f, got.head, got.size);
  if (r.ok) return Response.json({ id: f.id, name: f.name, mime: f.mime, size: got.size });
  await remove(f.path);
  return Response.json({ error: r.errors.file }, { status: 400 });
}
