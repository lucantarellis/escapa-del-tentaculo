import { ACCOUNTS, e2eEnv } from "./env";
import { analyzeVideo, signUp, STATE, test } from "./helpers";

test("una cuenta con un análisis", async ({ page }) => {
  await signUp(page, "Lucía Prueba", ACCOUNTS.creator);
  await analyzeVideo(page, "Tres errores al regar");
  await page.context().storageState({ path: STATE.creator });
});

test("una cuenta de administración con historial y tendencias de prueba", async ({ page }) => {
  await signUp(page, "Admin Prueba", ACCOUNTS.admin);
  await analyzeVideo(page, "Video base");
  await page.context().storageState({ path: STATE.admin });
  Object.assign(process.env, e2eEnv);
  const { seedHistory, seedTrends } = await import("./fixtures");
  await seedHistory(ACCOUNTS.admin);
  await seedTrends();
});
