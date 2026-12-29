import { listNotices, readNotices } from "@/lib/core/notices";
import { currentUser, getDb } from "@/lib/server";
const no = () => Response.json({ error: "Please sign in again." }, { status: 401 });
export async function GET() {
  const u = await currentUser();
  if (!u || u.role === "customer") return no();
  return Response.json(await listNotices(await getDb(), u.id), { headers: { "Cache-Control": "no-store" } });
}
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || u.role === "customer") return no();
  const b = await req.json().catch(() => null);
  if (typeof b?.id !== "string" || !/^\d{1,18}$/.test(b.id)) return Response.json({ error: "Not found." }, { status: 400 });
  await readNotices(await getDb(), u.id, b.id, b.all === true);
  return Response.json({ ok: true });
}
