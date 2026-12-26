import { timingSafeEqual } from "node:crypto";
import { sha } from "@/lib/core/auth";
import { runDaily } from "@/lib/daily";
export const maxDuration = 60;
/** Vercel sends CRON_SECRET with each scheduled call. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(Buffer.from(sha(req.headers.get("authorization") ?? "")), Buffer.from(sha(`Bearer ${secret}`)))) return new Response("Not allowed.", { status: 401 });
  const r = await runDaily();
  return Response.json(r, { status: r.errors.length ? 500 : 200 });
}
