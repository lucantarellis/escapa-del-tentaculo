import { expect, overflow, STATE, test } from "./helpers";

const PRIVATE = ["/dashboard", "/analyze", "/videos", "/compare", "/analytics", "/intelligence", "/intelligence/updates", "/intelligence/trending", "/intelligence/rising", "/intelligence/audio", "/intelligence/hooks", "/intelligence/editing", "/intelligence/niches", "/intelligence/opportunities", "/intelligence/report", "/profile", "/settings"];
const ADMIN = ["/admin", "/admin/changes", "/admin/sources", "/admin/signals", "/admin/trends", "/admin/scoring", "/admin/jobs", "/admin/users"];
const SIZES = { celular: { width: 375, height: 812 }, tablet: { width: 820, height: 1180 }, escritorio: { width: 1440, height: 900 } };

test.use({ storageState: STATE.admin });

for (const [name, viewport] of Object.entries(SIZES)) {
  for (const [group, paths] of Object.entries({ producto: PRIVATE, administración: ADMIN })) {
    test(`${name}: ninguna pantalla de ${group} desborda`, async ({ page }) => {
      await page.setViewportSize(viewport);
      for (const path of paths) {
        expect((await page.goto(path))?.status(), path).toBe(200);
        await expect(page.getByRole("heading", { level: 1 }).first(), path).toBeVisible();
        expect(await overflow(page), `${path} desborda`).toBeLessThanOrEqual(0);
      }
    });
  }

  test(`${name}: resultado, optimizador, informe, demo y portada no desbordan`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/videos");
    const href = await page.locator('a[href^="/videos/"]').first().getAttribute("href");
    for (const path of [href!, `${href!.split("?")[0]}/optimize`, "/demo"]) {
      expect((await page.goto(path))?.status(), path).toBe(200);
      await expect(page.getByRole("heading").first()).toBeVisible();
      expect(await overflow(page), `${path} desborda`).toBeLessThanOrEqual(0);
    }
  });
}

test("ningún enlace interno está roto", async ({ page }) => {
  const seen = new Set<string>();
  for (const path of ["/dashboard", "/videos", "/intelligence", "/settings", "/admin", "/demo"]) {
    await page.goto(path);
    for (const href of await page.locator("a[href^='/']").evaluateAll((links) => links.map((a) => a.getAttribute("href")!))) seen.add(href.split("#")[0]);
  }
  const results = await Promise.all([...seen].filter((h) => !h.startsWith("/api/")).map(async (h) => {
    const res = await page.request.get(h);
    // Con la carga por partes, un "no existe" que se descubre tarde viaja dentro del HTML y no en el código de estado.
    return [h, res.status(), (await res.text()).includes("NEXT_HTTP_ERROR_FALLBACK;404")] as const;
  }));
  expect(results.length).toBeGreaterThan(20);
  expect(results.filter(([, status, missing]) => status >= 400 || missing)).toEqual([]);
});

test("en celular, el menú lleva a todas las secciones", async ({ page }) => {
  await page.setViewportSize(SIZES.celular);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Más" }).click();
  await page.getByRole("link", { name: "Mi perfil creativo" }).click();
  await expect(page).toHaveURL(/\/profile/);
});
