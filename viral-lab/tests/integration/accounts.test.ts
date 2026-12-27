import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, db, schema } from "@/server/db";
import { seedKnowledge } from "@/server/intelligence/seed";
import { stopBoss } from "@/server/queue";
import { analysisStatus, videoDetail } from "@/server/services/analyses";
import { compareAnalyses, createComparison, getComparison, resolveComparisonsFor } from "@/server/services/comparisons";
import { dashboardData } from "@/server/services/dashboard";
import { librarySchema, listLibrary } from "@/server/services/library";
import { createOptimization, getOptimization, runOptimization } from "@/server/services/optimizations";
import { analyticsData, importPublications, publicationSchema, savePublication } from "@/server/services/publications";
import { getProfile } from "@/server/services/profile";
import { setPlan } from "@/server/services/admin";
import { usageSummary } from "@/server/services/usage";
import { completeUpload, createUpload, deleteVideo, getOwnedVideo } from "@/server/services/videos";
import { runAnalysis } from "@/server/analysis/pipeline";
import { startAnthropicStub, type Stub } from "../helpers/anthropic-stub";
import { analyze, makeUser, setEnv, uploadFile } from "../helpers/factory";
import { makeFixtureVideo } from "../helpers/video";

let stub: Stub, owner: string, stranger: string, videoId: string, analysisId: string;

beforeAll(async () => {
  stub = await startAnthropicStub();
  setEnv({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "clave-de-prueba", ANTHROPIC_BASE_URL: stub.url });
  await seedKnowledge();
  [owner, stranger] = await Promise.all([makeUser(), makeUser()]);
  videoId = await uploadFile(owner, makeFixtureVideo(), { title: "Video 100%" });
  analysisId = await analyze(owner, videoId);
  await runAnalysis(analysisId);
});
afterAll(async () => {
  await stopBoss();
  await stub.close();
  await closeDb();
});

describe("registro", () => {
  it("nadie puede asignarse rol ni plan, y el rol de administrador sale de la configuración", async () => {
    vi.doMock("next/headers", () => ({ headers: async () => new Headers() }));
    const { auth } = await import("@/server/auth");
    const signUp = (email: string, extra: object = {}) => auth().api.signUpEmail({ body: { name: "Ana", email, password: "una-clave-larga-123", ...extra } as never });
    await signUp("ana@viral.test");
    await signUp("admin@viral.test");
    await signUp("intrusa@viral.test", { role: "admin", plan: "business" });
    const users = await db().query.user.findMany({ where: (u, { inArray }) => inArray(u.email, ["ana@viral.test", "admin@viral.test", "intrusa@viral.test"]) });
    expect(Object.fromEntries(users.map((u) => [u.email, [u.role, u.plan]]))).toEqual({ "ana@viral.test": ["user", "pro"], "admin@viral.test": ["admin", "pro"], "intrusa@viral.test": ["user", "pro"] });
    await expect(signUp("corta@viral.test", { password: "corta" })).rejects.toThrow();
  });
});

describe("permisos", () => {
  it("ninguna operación acepta recursos de otra cuenta", async () => {
    const attempts = [
      () => getOwnedVideo(stranger, videoId), () => completeUpload(stranger, videoId), () => deleteVideo(stranger, videoId), () => analysisStatus(stranger, analysisId),
      () => videoDetail({ id: stranger, plan: "pro" }, videoId), () => analyze(stranger, videoId), () => createOptimization(stranger, analysisId, { tool: "hooks", instructions: "" }),
      () => createComparison(stranger, { analysisAId: analysisId, analysisBId: crypto.randomUUID() }),
      () => savePublication(stranger, publicationSchema.parse({ analysisId, platform: "tiktok", publishedAt: "2026-01-01", views: 10 })),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toMatchObject({ code: "not_found" });
    expect(await getOwnedVideo(owner, videoId)).toBeTruthy();
    expect((await listLibrary(stranger, librarySchema.parse({}))).total).toBe(0);
  });

  it("todas las tablas tienen RLS activo", async () => {
    const { rows } = await db().execute<{ tablename: string }>("select tablename from pg_tables where schemaname = 'public' and not rowsecurity" as never);
    expect(rows).toEqual([]);
  });
});

describe("subidas", () => {
  it("rechaza formato, tamaño y contenido falsos", async () => {
    await expect(createUpload(owner, { fileName: "a.exe", mime: "application/x-msdownload", sizeBytes: 10 })).rejects.toMatchObject({ status: 415 });
    await expect(createUpload(owner, { fileName: "a.mov", mime: "video/mp4", sizeBytes: 10 })).rejects.toMatchObject({ status: 415 });
    await expect(createUpload(owner, { fileName: "a.mp4", mime: "video/mp4", sizeBytes: 10 ** 12 })).rejects.toMatchObject({ status: 413 });
    const fs = await import("node:fs/promises");
    await fs.writeFile("/tmp/viral-falso.mp4", "<html>no soy un video</html>");
    await expect(uploadFile(owner, "/tmp/viral-falso.mp4")).rejects.toMatchObject({ code: "bad_content" });
  });
});

describe("créditos y planes", () => {
  it("no permite pasarse del saldo ni con pedidos simultáneos", async () => {
    const user = await makeUser("free");
    await db().insert(schema.usageEvents).values({ userId: user, kind: "analysis", credits: 35 });
    const ids = await Promise.all([1, 2, 3].map(() => uploadFile(user, makeFixtureVideo())));
    const results = await Promise.allSettled(ids.map((id) => analyze(user, id)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "no_credits" } });
    expect((await usageSummary(user)).used).toBe(45);
  });

  it("cierra el optimizador y el comparador en el plan Free", async () => {
    await setPlan(owner, "free");
    await expect(createOptimization(owner, analysisId, { tool: "hooks", instructions: "" })).rejects.toMatchObject({ code: "plan_required" });
    await expect(createComparison(owner, { analysisAId: analysisId, analysisBId: crypto.randomUUID() })).rejects.toMatchObject({ code: "plan_required" });
    await setPlan(owner, "pro");
  });
});

describe("optimizador", () => {
  const run = async (tool: "hooks" | "structure" | "subtitles" | "cover" | "captions" | "seo" | "script" | "cta") => {
    const id = await createOptimization(owner, analysisId, { tool, instructions: "" });
    await runOptimization(id);
    const row = await getOptimization(owner, id);
    expect(row.status, row.errorMessage ?? "").toBe("completed");
    return row.output as Record<string, never[]>;
  };

  it("las ocho herramientas guardan resultados anclados al video", async () => {
    expect((await run("hooks")).hooks).toHaveLength(10);
    const structure = await run("structure");
    expect(structure.order.map((o: { segment: number }) => o.segment)).toEqual([1, 0]);
    const subtitles = await run("subtitles");
    expect(subtitles.colors).toHaveLength(1);
    expect(subtitles.fixes[0]).toMatchObject({ time: null });
    const cover = await run("cover");
    expect(cover.best).toMatchObject({ segment: 0 });
    expect(cover.alternatives).toHaveLength(1);
    expect((await run("captions")).captions).toHaveLength(1);
    expect((await run("seo")).hashtags[0]).toMatchObject({ tag: "#edicióndevideo" });
    await run("script");
    await run("cta");
  });

  it("si falla del todo, avisa y devuelve los créditos", async () => {
    const before = (await usageSummary(owner)).used;
    const id = await createOptimization(owner, analysisId, { tool: "cta", instructions: "" });
    stub.handler = () => ({ __stop: "refusal" });
    await runOptimization(id);
    stub.handler = null;
    expect((await getOptimization(owner, id)).status).toBe("failed");
    expect((await usageSummary(owner)).used).toBe(before);
  });
});

describe("biblioteca, dashboard y resultados reales", () => {
  it("busca, filtra y ordena", async () => {
    const find = async (q: object) => (await listLibrary(owner, librarySchema.parse(q))).items.map((i) => i.title);
    expect(await find({ q: "100%" })).toEqual(["Video 100%"]);
    expect(await find({ q: "200" })).toEqual([]);
    expect(await find({ platform: "tiktok" })).toEqual([]);
    expect(await find({ minScore: 1, sort: "score_desc", platform: "cualquiera" })).toEqual(["Video 100%"]);
    expect((await listLibrary(owner, librarySchema.parse({}))).items[0].strip.length).toBeGreaterThan(3);
  });

  it("el dashboard no inventa: sin historial suficiente no hay observaciones", async () => {
    const data = await dashboardData(owner);
    expect(data).toMatchObject({ analyzed: 1, insights: [] });
    expect(data.average).toBeGreaterThan(0);
    const empty = await dashboardData(stranger);
    expect(empty).toMatchObject({ analyzed: 0, average: null, evolution: [], strengths: [], opportunities: [], insights: [] });
  });

  it("guarda métricas, importa CSV y actualiza en vez de duplicar", async () => {
    await expect(async () => publicationSchema.parse({ analysisId, platform: "tiktok", publishedAt: "2026-01-01" })).rejects.toThrow(/al menos una métrica/);
    await savePublication(owner, publicationSchema.parse({ analysisId, platform: "instagram_reels", publishedAt: "2026-01-01", views: 1000, likes: 50 }));
    const result = await importPublications(owner, "titulo,plataforma,fecha,visualizaciones,likes,finalizacion\nvideo 100%,Instagram,2026-01-01,\"12.500\",900,45%\nNo existe,TikTok,2026-01-01,1,1,\n");
    expect(result).toMatchObject({ saved: 1, errors: [{ line: 3 }] });
    const data = await analyticsData(owner);
    expect(data.items).toHaveLength(1);
    expect(data.items[0]).toMatchObject({ views: 12500, likes: 900, completionRate: 45, source: "csv", versusTypical: null });
    expect(data.categories).toEqual([]);
    expect((await getProfile(owner)).learnings?.analyses).toBe(1);
  });

  it("al borrar la cuenta se borra todo lo suyo", async () => {
    const user = await makeUser();
    await savePublicationFree(user);
    await db().delete(schema.user).where(eq(schema.user.id, user));
    expect(await db().query.creatorProfiles.findFirst({ where: eq(schema.creatorProfiles.userId, user) })).toBeUndefined();
  });
});

async function savePublicationFree(user: string) {
  await db().insert(schema.creatorProfiles).values({ userId: user });
}

describe("comparador", () => {
  it("no declara ganador cuando la diferencia entra en el margen", async () => {
    const row = (await db().query.analyses.findFirst({ where: eq(schema.analyses.id, analysisId), with: { categories: true } }))!;
    const side = (score: number) => ({ title: "x", score, low: score - 6, high: score + 6, technical: row.technical!, categories: row.categories });
    expect(compareAnalyses(side(70), side(68), "views")).toMatchObject({ winner: "tie", withinMargin: true });
    expect(compareAnalyses(side(80), side(60), "views")).toMatchObject({ winner: "a", withinMargin: false });
  });
});

describe("comparaciones que no se pueden resolver", () => {
  it("si una versión falla, la comparación se cierra con un motivo y devuelve el crédito", async () => {
    const other = await analyze(owner, await uploadFile(owner, makeFixtureVideo()));
    const before = (await usageSummary(owner)).used;
    const id = await createComparison(owner, { analysisAId: analysisId, analysisBId: other });
    expect((await usageSummary(owner)).used).toBe(before + 1);
    await db().update(schema.analyses).set({ status: "failed" }).where(eq(schema.analyses.id, other));
    await resolveComparisonsFor(other);
    expect(await getComparison(owner, id)).toMatchObject({ status: "failed", errorMessage: expect.stringContaining("puntaje") });
    expect((await usageSummary(owner)).used).toBe(before);
  });
});
