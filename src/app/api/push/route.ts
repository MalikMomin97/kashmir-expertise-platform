import { deviceSchema, dropDevice, saveDevice } from "@/lib/core/notices";
import { push, pushKeys } from "@/lib/push";
import { currentUser, getDb, sessionToken } from "@/lib/server";
const no = () => Response.json({ error: "Please sign in again." }, { status: 401 });
const staff = async () => { const u = await currentUser(); return u && u.role !== "customer" ? u : null; };
export async function GET() {
  if (!(await staff())) return no();
  return Response.json({ key: (await pushKeys()).public_key }, { headers: { "Cache-Control": "no-store" } });
}
/** `test` shows an alert straight away, to prove that they work on this computer. */
export async function POST(req: Request) {
  const u = await staff(), t = await sessionToken();
  if (!u || !t) return no();
  const b = await req.json().catch(() => null), d = deviceSchema.safeParse(b?.device);
  if (!d.success) return Response.json({ error: "This browser cannot show alerts." }, { status: 400 });
  await saveDevice(await getDb(), u.id, t, d.data);
  if (b.test === true) try {
    if (!(await push(d.data, { id: "test", title: "Alerts are on", body: "You will see new orders here on this computer.", link: "/admin" }))) throw new Error("gone");
  } catch (e) {
    console.error("Test alert failed", e instanceof Error ? e.message : e);
    return Response.json({ error: "The alert could not be sent. Please try again." }, { status: 502 });
  }
  return Response.json({ ok: true });
}
export async function DELETE(req: Request) {
  const u = await staff();
  if (!u) return no();
  const b = await req.json().catch(() => null);
  if (typeof b?.endpoint === "string") await dropDevice(await getDb(), u.id, b.endpoint);
  return Response.json({ ok: true });
}
