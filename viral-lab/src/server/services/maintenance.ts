import { sql } from "drizzle-orm";
import { db } from "@/server/db";

/** Conserva las últimas cinco capturas de cada fuente: alcanzan para comparar y revisar. */
export async function pruneSnapshots(keep = 5): Promise<number> {
  const res = await db().execute(sql`
    delete from source_snapshots where id in (
      select id from (select id, row_number() over (partition by source_id order by fetched_at desc) as n from source_snapshots) ranked where n > ${keep}
    )`);
  return res.rowCount ?? 0;
}
