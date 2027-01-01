import { listNotices, noticeMark, readNotices } from "@/lib/core/notices";
import { currentUser, getDb } from "@/lib/server";
const no = () => Response.json({ error: "Please sign in again." }, { status: 401 });
export async function GET(req: Request) {
  const u = await currentUser();
  if (!u || u.role === "customer") return no();
  const db = await getDb(), mark = await noticeMark(db, u.id), headers = { "Cache-Control": "no-store" };
  if (new URL(req.url).searchParams.get("have") === mark) return new Response(null, { status: 204, headers });
  return Response.json({ ...(await listNotices(db, u.id)), mark }, { headers });
}
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || u.role === "customer") return no();
  const b = await req.json().catch(() => null);
  if (typeof b?.id !== "string" || !/^\d{1,18}$/.test(b.id)) return Response.json({ error: "Not found." }, { status: 400 });
  await readNotices(await getDb(), u.id, b.id, b.all === true);
  return Response.json({ ok: true });
}
