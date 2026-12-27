import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/server/env";
import * as schema from "./schema";

type DB = NodePgDatabase<typeof schema>;
const globalStore = globalThis as unknown as { __viralPool?: Pool; __viralDb?: DB };

export function pool(): Pool {
  if (!globalStore.__viralPool) {
    const { DATABASE_URL, DATABASE_SSL } = env();
    globalStore.__viralPool = new Pool({
      connectionString: DATABASE_URL,
      max: 10,
      ssl: DATABASE_SSL === "require" ? { rejectUnauthorized: true } : undefined,
    });
  }
  return globalStore.__viralPool;
}

export function db(): DB {
  globalStore.__viralDb ??= drizzle(pool(), { schema });
  return globalStore.__viralDb;
}

export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type Executor = DB | Tx;
export { schema };

export async function closeDb() {
  await globalStore.__viralPool?.end();
  globalStore.__viralPool = undefined;
  globalStore.__viralDb = undefined;
}
