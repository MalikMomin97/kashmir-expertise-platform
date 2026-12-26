import { currentUser, getDb, staffReady } from "@/lib/server";
import { readableFile } from "@/lib/core/attach";
import { download } from "@/lib/storage";

export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  const f = u && (u.role === "customer" || staffReady(u)) ? await readableFile(await getDb(), u, (await ctx.params).id) : null;
  // Same answer for "missing" and "not yours", so ids cannot be probed.
  if (!f) return new Response("File not found.", { status: 404 });
  const d = await download(f.path, f.name);
  if ("url" in d) return new Response(null, { status: 302, headers: { Location: d.url, "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(d.data), { headers: {
    "Content-Type": f.mime, "Content-Length": String(d.data.length), "Cache-Control": "private, no-store",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
  } });
}
