import path from "node:path";
import { expect, test as base, type Page } from "@playwright/test";
import { PASSWORD, VIDEO } from "./env";

export const STATE = { creator: path.resolve("test-results/.auth/creator.json"), admin: path.resolve("test-results/.auth/admin.json") };

/** Cualquier error de consola, excepción o respuesta 5xx hace fallar la prueba que la provocó. */
export const test = base.extend<{ problems: string[] }>({
  problems: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(`${page.url()}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/status of 4\d\d/.test(m.text())) problems.push(`${page.url()}: ${m.text()}`); });
    page.on("response", (r) => { if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`); });
    await use(problems);
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function signUp(page: Page, name: string, email: string) {
  await page.goto("/signup");
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.waitForURL("**/dashboard");
}

/** Abre el selector como lo haría una persona. Se reintenta porque el botón responde recién cuando la página termina de cargar. */
export async function pickFile(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) {
  await expect(async () => {
    const chooser = page.waitForEvent("filechooser", { timeout: 1000 });
    await page.getByRole("button", { name: /Arrastrá tu video/ }).click();
    await (await chooser).setFiles(file);
  }).toPass({ timeout: 15_000 });
  await expect(page.getByLabel("Título")).toBeVisible();
}

/** Sube el video de la demo y espera el resultado. Devuelve el id del video. */
export async function analyzeVideo(page: Page, title: string) {
  await page.goto("/analyze");
  await pickFile(page, VIDEO);
  await page.getByLabel("Título").fill(title);
  await page.getByRole("radio", { name: "Instagram Reels" }).click();
  await page.getByLabel("Categoría").click();
  await page.getByRole("option", { name: "Educativo" }).click();
  await page.getByRole("button", { name: "Analizar video", exact: true }).click();
  await page.waitForURL(/\/videos\/[0-9a-f-]{36}/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Qué cambiar primero" })).toBeVisible({ timeout: 45_000 });
  return new URL(page.url()).pathname.split("/").pop()!;
}

export const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
