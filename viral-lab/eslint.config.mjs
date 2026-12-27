import next from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", "node_modules/**", "drizzle/**", "next-env.d.ts", "playwright-report/**", "test-results/**"] },
  ...next,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      // Los fotogramas salen de URLs firmadas y efímeras: next/image no aporta y exigiría abrir dominios.
      "@next/next/no-img-element": "off",
    },
  },
  {
    // El código de servidor nunca puede llegar al bundle del navegador.
    files: ["src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: ["@/server/*"], allowTypeImports: true, message: "Los componentes no importan código de servidor (solo tipos)." }] }],
    },
  },
];

export default config;
