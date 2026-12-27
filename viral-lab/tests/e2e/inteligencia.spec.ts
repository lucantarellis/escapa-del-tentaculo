import { expect, STATE, test } from "./helpers";

test.use({ storageState: STATE.admin });

test("las tendencias muestran fuente, antigüedad y con qué datos se clasificaron", async ({ page }) => {
  await page.goto("/intelligence/trending");
  const card = page.getByRole("article").filter({ hasText: "Antes y después en un corte" });
  await expect(card.getByText("Emergente")).toBeVisible();
  await expect(card.getByText(/verificado/)).toBeVisible();
  await expect(page.getByText("Texto escrito a mano")).toHaveCount(0);
  await card.getByRole("link", { name: /Antes y después/ }).click();
  await expect(page.getByText(/5 mediciones/).first()).toBeVisible();

  await page.goto("/intelligence/trending?market=US");
  await expect(page.getByText("Texto escrito a mano").first()).toBeVisible();
});

test("las señales tomadas de extractos no se presentan como verificadas", async ({ page }) => {
  await page.goto("/intelligence/updates");
  await expect(page.getByText("sin confirmar").first()).toBeVisible();
  await expect(page.getByText("La plataforma no publica cuánto pesa.").first()).toBeVisible();
});

test("una persona aprueba el cambio detectado y elige qué se aplica", async ({ page }) => {
  await page.goto("/admin/changes");
  const card = page.getByRole("article").filter({ hasText: "Cambió la guía de duración" }).or(page.locator("li").filter({ hasText: "Cambió la guía de duración" })).first();
  await card.getByRole("checkbox").first().check();
  await card.getByRole("button", { name: /Aprobar y aplicar/ }).click();
  await expect(page.getByText("[prueba] Nuevo límite")).toHaveCount(0);
  await page.goto("/admin/signals?platform=instagram_reels");
  await expect(page.getByText("[prueba] Nuevo límite")).toBeVisible();
});

test("carga una tendencia a mano y rechaza un CSV con errores por fila", async ({ page }) => {
  await page.goto("/admin/trends");
  await page.getByRole("button", { name: "Cargar tendencia" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nombre").fill("[prueba] Cargada a mano");
  await dialog.getByLabel("Descripción").fill("Una tendencia de prueba.");
  await dialog.getByLabel("Categoría").click();
  await page.getByRole("option", { name: "Memes" }).click();
  await dialog.getByLabel("Fuente", { exact: true }).fill("[prueba] Planilla");
  await dialog.getByLabel("Enlace a la fuente").fill("https://example.com/planilla");
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("row", { name: /Cargada a mano/ })).toContainText("Sin clasificar");

  await page.getByRole("button", { name: "Importar CSV" }).click();
  await page.getByRole("dialog").locator("input[type=file]").setInputFiles({ name: "t.csv", mimeType: "text/csv", buffer: Buffer.from("nombre,descripcion\nSolo nombre,\n") });
  await expect(page.getByRole("dialog").getByText(/falta|fila/i).first()).toBeVisible();
});

test("el dashboard y las estadísticas salen del historial", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("8 videos");
  await expect(page.getByText(/abren con una imagen en movimiento puntúan/)).toBeVisible();
  await page.goto("/analytics");
  await expect(page.getByRole("heading", { name: "Anticipado y real" })).toBeVisible();
});
