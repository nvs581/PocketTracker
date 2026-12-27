// Applies this project's migrations to a remote Turso database directly,
// bypassing `prisma migrate deploy`. Safe to run repeatedly: it only
// applies migration folders that aren't already recorded as applied,
// whether that's all of them (brand-new database) or just the ones added
// since the last time this ran (an existing database catching up).
//
// Why this exists: Prisma Migrate's CLI cannot connect to a libsql:// URL
// directly (P1013 "scheme not recognized") — that's only supported by the
// driver-adapter path the running app uses for queries, not by the Migrate
// engine in this Prisma version. The documented workaround is to apply the
// already-generated migration SQL straight to the database. This script
// does that, and also stamps Prisma's own `_prisma_migrations` bookkeeping
// table so the remote database's migration history looks the same as if
// `migrate deploy` had run normally.
//
// Requires DATABASE_URL (+ TURSO_AUTH_TOKEN) pointed at the remote database
// -- pass them inline for this one command, never store real remote
// credentials in a local file:
//   DATABASE_URL="libsql://..." TURSO_AUTH_TOKEN="..." node scripts/apply-schema-to-remote.mjs

import "dotenv/config";
import { createClient } from "@libsql/client";
import { createHash } from "node:crypto";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, "..", "prisma", "migrations");

const { DATABASE_URL, TURSO_AUTH_TOKEN } = process.env;

if (!DATABASE_URL || !DATABASE_URL.startsWith("libsql://")) {
  console.error(
    "DATABASE_URL must be set to a remote libsql:// URL (see docs/database-setup.md Part 2)."
  );
  process.exit(1);
}

const client = createClient({ url: DATABASE_URL, authToken: TURSO_AUTH_TOKEN });

function migrationFolders() {
  return readdirSync(migrationsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

async function tableExists(name) {
  const res = await client.execute({
    sql: `SELECT name FROM sqlite_master WHERE type='table' AND name=?`,
    args: [name],
  });
  return res.rows.length > 0;
}

async function ensureMigrationsTable() {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" TEXT PRIMARY KEY NOT NULL,
      "checksum" TEXT NOT NULL,
      "finished_at" DATETIME,
      "migration_name" TEXT NOT NULL,
      "logs" TEXT,
      "rolled_back_at" DATETIME,
      "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
      "applied_steps_count" INTEGER UNSIGNED NOT NULL DEFAULT 0
    )
  `);
}

async function appliedMigrationNames() {
  if (!(await tableExists("_prisma_migrations"))) return new Set();
  const res = await client.execute(`SELECT migration_name FROM "_prisma_migrations"`);
  return new Set(res.rows.map((row) => row.migration_name));
}

async function main() {
  await ensureMigrationsTable();
  const applied = await appliedMigrationNames();

  const pending = migrationFolders().filter((folder) => !applied.has(folder));
  if (pending.length === 0) {
    console.log("Nothing to do — remote database already has every local migration applied.");
    return;
  }

  console.log(`${applied.size} migration(s) already applied. Applying ${pending.length} new one(s):`);

  for (const folder of pending) {
    const sqlPath = join(migrationsDir, folder, "migration.sql");
    const sql = readFileSync(sqlPath, "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    const id = randomBytes(16).toString("hex");

    console.log(`Applying ${folder}...`);
    await client.executeMultiple(sql);

    await client.execute({
      sql: `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, started_at, applied_steps_count) VALUES (?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, 1)`,
      args: [id, checksum, folder],
    });
  }

  console.log("\nSchema applied. Remote database now matches prisma/schema.prisma.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => client.close());
