import { currentUser, getDb } from "@/lib/server";
import { readableFile } from "@/lib/core/attach";
import { DAY, download, viewUrl } from "@/lib/storage";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  const f = u ? await readableFile(await getDb(), u, (await ctx.params).id) : null;
  // Same answer for "missing" and "not yours", so ids cannot be probed.
  if (!f) return new Response("File not found.", { status: 404 });
  // `?view` is a picture shown on a page: the browser may keep it for a day instead of fetching it each time.
  const view = f.mime.startsWith("image/") && new URL(req.url).searchParams.has("view"), keep = `private, max-age=${DAY}`;
  const url = view ? await viewUrl(f.path) : null;
  if (url) return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": keep } });
  const d = await download(f.path, f.name);
  if ("url" in d) return new Response(null, { status: 302, headers: { Location: d.url, "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(d.data), { headers: {
    "Content-Type": f.mime, "Content-Length": String(d.data.length), "Cache-Control": view ? keep : "private, no-store",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
  } });
}
