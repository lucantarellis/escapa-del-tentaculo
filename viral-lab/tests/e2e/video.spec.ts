import type { Page } from "@playwright/test";
import { analyzeVideo, expect, STATE, test } from "./helpers";

test.use({ storageState: STATE.creator });

const openFirst = async (page: Page) => {
  await page.goto("/videos");
  await page.getByRole("link", { name: /Tres errores al regar/ }).first().click();
  await expect(page.getByRole("heading", { name: "Timeline Analyzer" })).toBeVisible();
};

test("el resultado explica el score y el timeline reproduce cada tramo", async ({ page }) => {
  await openFirst(page);
  await expect(page.getByText(/entre \d+ y \d+/).first()).toBeVisible();
  await expect(page.getByText("Las 12 categorías")).toBeVisible();

  const tabs = page.getByRole("tablist").getByRole("tab");
  expect(await tabs.count()).toBeGreaterThanOrEqual(4);
  await tabs.nth(1).click();
  const time = () => page.locator("video").first().evaluate((v: HTMLVideoElement) => v.currentTime);
  await page.getByRole("button", { name: "Ver tramo" }).click();
  await expect.poll(time).toBeGreaterThan(2.5);
  // Se detiene solo al terminar el tramo elegido.
  await expect.poll(() => page.locator("video").first().evaluate((v: HTMLVideoElement) => v.paused), { timeout: 10_000 }).toBe(true);
  expect(await time()).toBeLessThan(7);

  await page.getByRole("button", { name: /Hook visual/ }).first().click();
  await expect(page.getByText("Primer fotograma").first()).toBeVisible();
});

test("OPTIMIZE MY VIDEO genera hooks y los conserva", async ({ page }) => {
  await openFirst(page);
  await page.getByRole("link", { name: "OPTIMIZE MY VIDEO" }).click();
  await page.getByRole("button", { name: "Generar" }).click();
  await expect(page.getByText("Hook 10", { exact: false })).toBeVisible({ timeout: 20_000 });
  await page.reload();
  await expect(page.getByText("Hook 10", { exact: false })).toBeVisible();
});

test("compara dos versiones y las lista", async ({ page }) => {
  await analyzeVideo(page, "Tres errores, versión corta");
  await page.goto("/compare");
  await page.getByRole("combobox", { name: "Elegir la versión A de la biblioteca" }).click();
  await page.getByRole("option", { name: /Tres errores al regar/ }).click();
  await page.getByRole("combobox", { name: "Elegir la versión B de la biblioteca" }).click();
  await page.getByRole("option", { name: /versión corta/ }).click();
  await page.getByRole("button", { name: "Comparar versiones" }).click();
  await page.waitForURL(/\/compare\/[0-9a-f-]{36}/);
  // Son el mismo archivo: tiene que decir que están parejas, sin inventar un ganador.
  await expect(page.getByRole("heading", { name: /Las dos versiones están parejas/ })).toBeVisible({ timeout: 15_000 });
});

test("busca, vuelve a analizar y elimina un video", async ({ page }) => {
  await analyzeVideo(page, "Para borrar");
  await page.getByRole("button", { name: "Más acciones" }).click();
  await page.getByRole("link", { name: "Volver a analizar" }).click();
  await expect(page).toHaveURL(/\/analyze\?video=/);
  await expect(page.getByLabel("Título")).toHaveCount(0);

  await page.goto("/videos");
  await page.getByRole("searchbox").or(page.getByPlaceholder("Buscar por título")).first().fill("para borrar");
  await expect(page.getByRole("link", { name: /Tres errores al regar/ })).toHaveCount(0);
  await page.getByRole("link", { name: /Para borrar/ }).first().click();
  await page.getByRole("button", { name: "Más acciones" }).click();
  await page.getByRole("button", { name: "Eliminar video" }).click();
  await page.getByRole("button", { name: "Eliminar", exact: true }).click();
  await page.waitForURL(/\/videos$/);
  await expect(page.getByRole("link", { name: /Para borrar/ })).toHaveCount(0);
});

test("guarda el perfil y carga resultados reales", async ({ page }) => {
  await page.goto("/profile");
  await page.getByLabel("Nicho").fill("Plantas de interior");
  await page.getByRole("button", { name: "Guardar perfil" }).click();
  await expect(page.getByText("Todo guardado.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Nicho")).toHaveValue("Plantas de interior");

  await page.goto("/analytics");
  await page.getByRole("button", { name: "Cargar resultados" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Video").click();
  await page.getByRole("option", { name: /Tres errores al regar/ }).first().click();
  await dialog.getByLabel("Fecha de publicación").fill("2026-01-15");
  await dialog.getByLabel("Visualizaciones").fill("12500");
  await dialog.getByLabel("Likes").fill("800");
  await dialog.getByRole("button", { name: /Guardar/ }).click();
  await expect(page.getByRole("cell", { name: "12.500" })).toBeVisible();
});
