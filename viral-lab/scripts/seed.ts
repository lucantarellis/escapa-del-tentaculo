import "./env";
import { closeDb } from "@/server/db";
import { seedKnowledge } from "@/server/intelligence/seed";

await seedKnowledge();
console.log("Base de conocimiento lista: fuentes, señales, versiones de scoring y horarios.");
await closeDb();
