import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { TEST_DATABASE_URL, TEST_WORKERS, workerDatabaseUrl } from "./env";

/** Migra una base plantilla y la copia para cada proceso de pruebas. Se niega a tocar cualquier otra. */
export default async function setup() {
  const name = new URL(TEST_DATABASE_URL).pathname.slice(1);
  if (!name.endsWith("_test")) throw new Error(`La base de pruebas tiene que terminar en "_test" (es "${name}").`);
  const pool = new Pool({ connectionString: TEST_DATABASE_URL });
  await pool.query("drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade; drop schema if exists pgboss cascade");
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  await pool.end();

  const admin = new URL(TEST_DATABASE_URL);
  admin.pathname = "/postgres";
  const server = new Pool({ connectionString: admin.toString(), max: 1 });
  for (let i = 1; i <= TEST_WORKERS; i++) {
    const copy = new URL(workerDatabaseUrl(i)).pathname.slice(1);
    await server.query(`drop database if exists "${copy}" with (force)`);
    await server.query(`create database "${copy}" template "${name}"`);
  }
  await server.end();
}
