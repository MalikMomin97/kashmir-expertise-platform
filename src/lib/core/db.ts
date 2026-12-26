import { readFile, readdir, mkdir } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "./data-dir.ts";

export type Row = Record<string, any>;
export interface Q { query<T = Row>(text: string, params?: unknown[]): Promise<T[]> }
export interface Db extends Q {
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

/** Embedded PostgreSQL. `dir` undefined = in memory (tests). */
export async function openLocal(dir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dir) await mkdir(dir, { recursive: true });
  const pg = dir ? new PGlite(dir) : new PGlite();
  await pg.waitReady;
  return {
    query: async (t, p) => (await pg.query(t, p as any[])).rows as any,
    tx: (fn) => pg.transaction((t) => fn({ query: async (s, p) => (await t.query(s, p as any[])).rows as any })) as any,
    exec: async (s) => { await pg.exec(s); },
    close: () => pg.close(),
  };
}

export async function openRemote(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  const local = ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
  const sql = postgres(url, { prepare: false, max: 5, idle_timeout: 20, ssl: local ? false : "require" });
  return {
    query: async (t, p) => [...(await sql.unsafe(t, (p ?? []) as any[]))] as any,
    tx: (fn) => sql.begin((s) => fn({ query: async (t, p) => [...(await s.unsafe(t, (p ?? []) as any[]))] as any })) as any,
    exec: async (s) => { await sql.unsafe(s); },
    close: () => sql.end(),
  };
}

export function openFromEnv(): Promise<Db> {
  if (process.env.DATABASE_URL) return openRemote(process.env.DATABASE_URL);
  if (process.env.VERCEL) throw new Error("DATABASE_URL is required when hosted.");
  return openLocal(dataDir("pg"));
}

export async function migrate(db: Db, dir = path.join(/*turbopackIgnore: true*/ process.cwd(), "db", "migrations")): Promise<string[]> {
  await db.exec("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now()); alter table schema_migrations enable row level security;");
  const done = new Set((await db.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name));
  const applied: string[] = [];
  for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    const sql = await readFile(path.join(dir, name), "utf8");
    await db.exec(`begin;\n${sql}\ninsert into schema_migrations(name) values ('${name.replaceAll("'", "''")}');\ncommit;`);
    applied.push(name);
  }
  return applied;
}

/** Pass JSON as text (`$1::text::jsonb`) so both drivers encode it identically. */
export const json = (v: unknown) => JSON.stringify(v);

export function uniqueViolation(e: unknown): string | null {
  const x = e as any;
  return x?.code === "23505" ? String(x.constraint_name ?? x.constraint ?? "unique") : null;
}
