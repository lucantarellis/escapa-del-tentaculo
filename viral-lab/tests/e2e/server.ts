/**
 * Levanta todo lo que hace falta para probar de punta a punta: base limpia, IA de prueba, web y worker.
 * Playwright lo inicia solo. Con E2E_DEV=1 usa `next dev`; si no, el mismo build que va a producción.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { startAnthropicStub } from "../helpers/anthropic-stub";
import { E2E_DATABASE_URL, STUB_PORT, VIDEO, e2eEnv } from "./env";

const url = new URL(E2E_DATABASE_URL);
const name = url.pathname.slice(1);
if (!/^[a-z0-9_]+_test$/.test(name)) throw new Error(`La base de pruebas tiene que terminar en "_test" (es "${name}").`);

const server = new Pool({ connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).toString(), max: 1 });
await server.query(`drop database if exists "${name}" with (force)`);
await server.query(`create database "${name}"`);
await server.end();
const pool = new Pool({ connectionString: E2E_DATABASE_URL });
await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
await pool.end();
fs.rmSync(e2eEnv.STORAGE_LOCAL_DIR, { recursive: true, force: true });

if (!fs.existsSync(VIDEO)) execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", "public/demo/video.mp4", "-c:v", "libvpx", "-deadline", "realtime", "-cpu-used", "8", "-b:v", "900k", "-c:a", "libvorbis", VIDEO]);

await startAnthropicStub(STUB_PORT);
Object.assign(process.env, e2eEnv);
const { seedKnowledge } = await import("@/server/intelligence/seed");
await seedKnowledge();

const env = { ...process.env, ...e2eEnv };
// Sin npx de por medio: así la señal de cierre llega al proceso y no quedan servidores colgados.
const start = (command: string, args: string[], extra: Record<string, string> = {}) => {
  const child = spawn(command, args, { stdio: "inherit", env: { ...env, ...extra } });
  child.on("exit", (code) => { if (!closing) { console.error(`${command} ${args[0]} terminó con código ${code}`); shutdown(1); } });
  return child;
};
let closing = false;
const children = [start("node", ["--import", "tsx", "src/worker/index.ts"])];
if (process.env.E2E_DEV) {
  children.push(start("node", ["node_modules/next/dist/bin/next", "dev", "-p", e2eEnv.PORT]));
} else {
  const out = path.resolve(".next/standalone");
  if (!fs.existsSync(path.join(out, "server.js"))) throw new Error("Falta el build: corré npm run build antes, o usá E2E_DEV=1.");
  fs.cpSync(".next/static", path.join(out, ".next/static"), { recursive: true });
  fs.cpSync("public", path.join(out, "public"), { recursive: true });
  children.push(start("node", [path.join(out, "server.js")], { NODE_ENV: "production" }));
}

function shutdown(code = 0) {
  closing = true;
  for (const c of children) c.kill("SIGTERM");
  setTimeout(() => process.exit(code), 500);
}
process.on("SIGINT", () => shutdown());
process.on("SIGTERM", () => shutdown());
