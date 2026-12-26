// npm run setup                               create/update tables and add the sample catalogue
// npm run setup -- <email> <mobile> [name]    also create the owner account
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dataDir } from "../src/lib/core/data-dir.ts";
import { migrate, openFromEnv } from "../src/lib/core/db.ts";
import { seedServices } from "../src/lib/core/services.ts";
import { register } from "../src/lib/core/auth.ts";
import { MAX_BYTES } from "../src/lib/core/files.ts";

const db = await openFromEnv();
try {
  console.log("Tables updated:", (await migrate(db)).join(", ") || "already up to date");
  console.log("Sample services added:", await seedServices(db));
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, SUPABASE_BUCKET: bucket = "order-files" } = process.env;
  if (url && key) {
    const storage = createClient(url, key, { auth: { persistSession: false } }).storage, found = await storage.listBuckets();
    if (found.error) throw found.error;
    const b = found.data.find((x) => x.name === bucket);
    if (b?.public) throw new Error(`The storage bucket "${bucket}" is public. Make it private in Supabase, then run this again.`);
    if (!b) {
      const r = await storage.createBucket(bucket, { public: false, fileSizeLimit: MAX_BYTES, allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"] });
      if (r.error) throw r.error;
    }
    console.log("Private file storage:", b ? "already there" : "created");
  }
  const [email, mobile, name = "Kashmir Expertise"] = process.argv.slice(2);
  if (email) {
    const password = randomBytes(12).toString("base64url");
    const r = await register(db, { email, mobile: mobile ?? "", name, shop_name: "", password }, "owner");
    if (!r.ok) { console.error(r.errors); process.exitCode = 1; }
    else {
      await mkdir(dataDir(), { recursive: true });
      await writeFile(dataDir("owner-login.txt"), `Email: ${email}\nPassword: ${password}\n\nChange this password after signing in, then delete this file.\n`);
      console.log("Owner created. Login details are in", dataDir("owner-login.txt"));
    }
  }
} finally { await db.close(); }
