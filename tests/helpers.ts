import { randomBytes } from "node:crypto";
import { migrate, openLocal, openRemote } from "../src/lib/core/db.ts";
import { register } from "../src/lib/core/auth.ts";
import { settleTopup } from "../src/lib/core/wallet.ts";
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
  const fund = async (id: string, rupees: number) => {
    for (let left = rupees; left > 0; left -= 50000) {
      const [t] = await db.query("insert into topups(user_id,amount_paise,provider,expires_at) values ($1,$2::int,'test',now()+interval '1 hour') returning id", [id, Math.min(left, 50000) * 100]);
      const r = await settleTopup(db, t.id, id, true);
      if (!r.ok) throw new Error(JSON.stringify(r.errors));
    }
  };
  const user = async (over: object = {}, role: any = "customer", money = 20000) => {
    n++;
    const r = await register(db, { name: "Test User", mobile: `98765432${String(n).padStart(2, "0")}`, email: `u${n}@example.com`, shop_name: "", password: "Correct-horse1", ...over }, role);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    if (role === "customer" && money) await fund(r.userId, money);
    return r.userId;
  };
  return { db, user, fund, svc: (name: string) => services.find((s) => s.name === name)! };
}
