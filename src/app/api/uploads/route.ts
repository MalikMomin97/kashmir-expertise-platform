import { currentUser, getDb, staffReady } from "@/lib/server";
import { beginUpload } from "@/lib/core/files";
import { uploadUrl } from "@/lib/storage";

export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || (u.role !== "customer" && !staffReady(u))) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const r = await beginUpload(await getDb(), u.id, await req.json().catch(() => null));
  if (!r.ok) return Response.json({ error: r.errors.file }, { status: 400 });
  return Response.json({ id: r.file.id, url: await uploadUrl(r.file.id, r.file.path) });
}
