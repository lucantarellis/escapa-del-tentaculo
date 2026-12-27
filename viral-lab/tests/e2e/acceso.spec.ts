import { ACCOUNTS, BASE_URL, PASSWORD } from "./env";
import { expect, pickFile, STATE, test } from "./helpers";

test("sin sesión, las pantallas privadas llevan al ingreso y la API responde 401", async ({ page, request }) => {
  for (const path of ["/dashboard", "/videos", "/analytics", "/admin"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
  expect((await request.get("/api/notifications")).status()).toBe(401);
});

test("una contraseña equivocada se explica y la correcta entra", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(ACCOUNTS.creator);
  await page.getByLabel("Contraseña").fill("otra-clave-cualquiera");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test("la portada y la demo se ven sin cuenta, y la demo está etiquetada", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /ejemplo|demo/i }).first().click();
  await expect(page).toHaveURL(/\/demo/);
  await expect(page.getByText(/demostración|demo/i).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Timeline Analyzer" })).toBeVisible();
});

test.describe("con sesión de creador", () => {
  test.use({ storageState: STATE.creator });

  test("no entra a administración ni a videos de otra cuenta", async ({ page, browser }) => {
    const admin = await browser.newContext({ storageState: STATE.admin });
    const adminPage = await admin.newPage();
    await adminPage.goto("/videos");
    const foreign = await adminPage.locator('a[href^="/videos/"]').first().getAttribute("href");
    await admin.close();
    await page.goto(foreign!);
    await expect(page.getByText("No encontramos lo que buscabas")).toBeVisible();
    await expect(page.getByText("Timeline Analyzer")).toHaveCount(0);
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/dashboard/);
    expect((await page.request.post("/api/admin/jobs/intel.trends.sync", { headers: { origin: BASE_URL } })).status()).toBe(403);
  });

  test("rechaza pedidos de otro origen", async ({ page }) => {
    const res = await page.request.patch("/api/profile", { headers: { origin: "https://otro-sitio.example" }, data: {} });
    expect(res.status()).toBe(403);
  });

  test("rechaza un archivo que solo dice ser video", async ({ page }) => {
    const fake = { name: "falso.mp4", mimeType: "video/mp4", buffer: Buffer.from("<html>no soy un video</html>") };
    await page.goto("/analyze");
    await pickFile(page, fake);
    await page.getByLabel("Categoría").click();
    await page.getByRole("option", { name: "Humor" }).click();
    await page.getByRole("button", { name: "Analizar video", exact: true }).click();
    await expect(page.getByText("El contenido del archivo no corresponde a un video válido", { exact: false }).first()).toBeVisible();
    await expect(page).toHaveURL(/\/analyze/);
  });
});
