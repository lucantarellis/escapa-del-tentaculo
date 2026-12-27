import "./env";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { closeDb, db } from "@/server/db";

await migrate(db(), { migrationsFolder: "drizzle" });
console.log("Migraciones aplicadas.");
await closeDb();
