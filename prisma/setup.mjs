import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";

const url = process.env.DATABASE_URL;
if (!url?.startsWith("file:./") || !/^file:\.\/[a-zA-Z0-9._-]+\.db$/.test(url)) {
  throw new Error("Set DATABASE_URL to a local SQLite filename such as file:./cafe.db.");
}
const database = new DatabaseSync(fileURLToPath(new URL(url.slice(5), import.meta.url)));
try {
  database.exec("BEGIN IMMEDIATE");
  const migrations = ["20261201000000_initial", "20261201000100_invoice_details", "20261201000200_pos"];
  const { user_version: version } = database.prepare("PRAGMA user_version").get();
  if (version > migrations.length) throw new Error("This database uses a newer schema version.");
  for (const migration of migrations.slice(version)) {
    const source = new URL("./migrations/" + migration + "/migration.sql", import.meta.url);
    database.exec(readFileSync(source, "utf8"));
  }
  database.exec("PRAGMA user_version = " + migrations.length);
  database.exec("COMMIT");
} finally {
  database.close();
}
await import("./seed.mjs");
