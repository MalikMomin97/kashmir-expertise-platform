import { randomBytes } from "node:crypto";
import { migrate, openLocal, openRemote } from "../src/lib/core/db.ts";
import { register } from "../src/lib/core/auth.ts";
import { amountDue, markPaid } from "../src/lib/core/payments.ts";
import type { Order } from "../src/lib/core/types.ts";
import { seedServices, listServices } from "../src/lib/core/services.ts";
/** TEST_DATABASE_URL runs the tests on a real server, in a new database each time. It must not be the live one. */
async function open() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return openLocal();
  const name = `ke_test_${randomBytes(6).toString("hex")}`, admin = await openRemote(url);
  await admin.exec(`create database ${name}`);
  await admin.close();
  const u = new URL(url); u.pathname = `/${name}`;
  return openRemote(u.href);
}
export async function setup() {
  const db = await open();
  await migrate(db);
  await seedServices(db);
  const services = await listServices(db, false);
  let n = 0;
  /** The shop confirms whatever this order has to pay. */
  const pay = async (id: string, by: string) => {
    const [o] = await db.query<Order>("select * from orders where id=$1", [id]), r = await markPaid(db, by, id, amountDue(o)!.paise, "");
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
  };
  const user = async (over: object = {}, role: any = "customer") => {
    n++;
    const r = await register(db, { name: "Test User", mobile: `98765432${String(n).padStart(2, "0")}`, email: `u${n}@example.com`, shop_name: "", password: "Correct-horse1", ...over }, role);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    return r.userId;
  };
  return { db, user, pay, svc: (name: string) => services.find((s) => s.name === name)! };
}
