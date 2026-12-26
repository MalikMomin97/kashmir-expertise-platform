// npm run reset-two-step -- <email>    for an owner who has lost their phone
import { openFromEnv } from "../src/lib/core/db.ts";
const db = await openFromEnv();
try {
  const r = await db.tx(async (q) => {
    const [u] = await q.query("update users set totp_secret=null, totp_pending=null where email=lower($1) and role<>'customer' returning id, name", [process.argv[2] ?? ""]);
    if (u) { await q.query("delete from sessions where user_id=$1", [u.id]); await q.query("insert into activity_log(action,record,detail) values ('Reset two-step login',$1,'From the command line')", [u.name]); }
    return u;
  });
  console.log(r ? `Two-step login is off for ${r.name}. Sign in and set it up again.` : "No owner or staff account has that email.");
} finally { await db.close(); }
