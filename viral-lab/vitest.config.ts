import path from "node:path";
import { defineConfig } from "vitest/config";

const alias = { "@": path.resolve(import.meta.dirname, "src") };

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node", setupFiles: ["tests/helpers/env.ts"] } },
      {
        resolve: { alias },
        test: {
          name: "integration", include: ["tests/integration/**/*.test.ts"], environment: "node", setupFiles: ["tests/helpers/env.ts"], globalSetup: ["tests/helpers/database.ts"],
          // Una base real por proceso (ver TEST_WORKERS en tests/helpers/env.ts).
          maxWorkers: 4, testTimeout: 60_000, hookTimeout: 60_000,
        },
      },
    ],
  },
});
