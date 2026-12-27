import fs from "node:fs";

/** Carga .env para los procesos que no pasan por Next. Lo que ya está definido en el entorno gana. */
for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
