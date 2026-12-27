import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { runAnalysis } from "@/server/analysis/pipeline";
import { closeDb, db, schema } from "@/server/db";
import { seedKnowledge } from "@/server/intelligence/seed";
import { ingestTrends } from "@/server/intelligence/trends-sync";
import { stopBoss } from "@/server/queue";
import { videoDetail } from "@/server/services/analyses";
import { createComparison, getComparison } from "@/server/services/comparisons";
import { listNotifications } from "@/server/services/notifications";
import { usageSummary } from "@/server/services/usage";
import { evaluationReply, startAnthropicStub, type Stub } from "../helpers/anthropic-stub";
import { analyze, makeUser, setEnv, uploadFile } from "../helpers/factory";
import { FIXTURE, makeFixtureVideo } from "../helpers/video";

let stub: Stub;
let video: string;

const withAI = () => setEnv({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "clave-de-prueba", ANTHROPIC_BASE_URL: stub.url });
const withoutAI = () => setEnv({ AI_PROVIDER: "none", ANTHROPIC_API_KEY: undefined });

beforeAll(async () => {
  stub = await startAnthropicStub();
  video = makeFixtureVideo();
  await seedKnowledge();
});
afterEach(() => {
  stub.handler = null;
  stub.calls.length = 0;
  withoutAI();
});
afterAll(async () => {
  await stopBoss();
  await stub.close();
  await closeDb();
});

const load = (id: string) => db().query.analyses.findFirst({ where: eq(schema.analyses.id, id), with: { categories: true, segments: { orderBy: (s, { asc }) => asc(s.idx) } } });

describe("sin proveedor de IA", () => {
  it("mide el archivo, no inventa un score y devuelve los créditos", async () => {
    const user = await makeUser();
    const id = await analyze(user, await uploadFile(user, video));
    expect((await usageSummary(user)).used).toBe(10);
    await runAnalysis(id);
    const row = (await load(id))!;
    expect(row.status).toBe("technical_only");
    expect(row.score).toBeNull();
    expect(row.technical?.cuts).toEqual(FIXTURE.cuts);
    expect(row.categories.every((c) => c.score === null && !c.applicable)).toBe(true);
    expect(row.segments.every((s) => s.verdict === null)).toBe(true);
    expect(row.result?.limitations[0]).toMatch(/proveedor de IA/);
    expect(row.stages.find((s) => s.key === "evaluate")?.status).toBe("skipped");
    expect((await usageSummary(user)).used).toBe(0);
  });
});

describe("con proveedor de IA", () => {
  it("completa el recorrido: score, timeline anclado al video, señales y tendencias", async () => {
    withAI();
    await ingestTrends([{
      name: "Error y corrección", description: "Mostrar primero el error y después cómo se arregla.", platform: "instagram_reels", category: "educational_format", country: "AR", language: "es",
      niches: ["educational"], origin: "manual", sourceName: "Carga de prueba", sourceUrl: "https://example.com/t", reliability: "observation",
    }]);
    const user = await makeUser();
    const videoId = await uploadFile(user, video, { title: "Tres errores" });
    const id = await analyze(user, videoId);
    await runAnalysis(id);
    const row = (await load(id))!;
    expect(row.errorMessage).toBeNull();
    expect(row.status).toBe("completed");

    // Los intervalos salen de los cortes reales y cubren el video sin huecos.
    expect(row.segments[0].startSec).toBe(0);
    expect(row.segments.at(-1)!.endSec).toBeCloseTo(FIXTURE.duration, 0);
    row.segments.slice(1).forEach((s, i) => expect(s.startSec).toBe(row.segments[i].endSec));
    expect(row.segments.every((s) => s.verdict !== null && s.frameKey !== null)).toBe(true);

    // El score lo calcula el código, dentro de su rango y sin contar lo que no aplica.
    expect(row.score).toBeGreaterThan(50);
    expect(row.scoreLow!).toBeLessThan(row.score!);
    expect(row.scoreHigh!).toBeGreaterThan(row.score!);
    expect(row.categories).toHaveLength(12);
    const cta = row.categories.find((c) => c.key === "cta")!;
    expect(cta).toMatchObject({ applicable: false, score: null, weight: 0 });
    expect(row.categories.reduce((s, c) => s + c.weight, 0)).toBeCloseTo(100, 0);

    // Lo que la IA inventó fuera del video se descartó.
    const times = row.categories.flatMap((c) => c.criteria.flatMap((k) => k.timestamps));
    expect(Math.max(...times)).toBeLessThanOrEqual(FIXTURE.duration + 0.1);
    expect(row.result!.priorities[0].signalIds).toHaveLength(1);
    expect(row.profile!.onScreenText).toHaveLength(1);

    // El volumen se mide, no se opina.
    expect(row.categories.find((c) => c.key === "audio")!.criteria.find((c) => c.key === "volume")?.source).toBe("measured");

    expect(row.result!.eligibility.length).toBeGreaterThan(4);
    expect(row.result!.trendMatches[0]).toMatchObject({ name: "Error y corrección", howToApply: expect.stringContaining("[prueba]") });
    expect(row.knowledge!.signals.every((s) => s.platform === "instagram_reels")).toBe(true);
    expect(row.knowledge!.scoringVersions[0].version).toBe("1.0");
    expect((await usageSummary(user)).used).toBe(10);
    expect((await listNotifications(user)).items[0].kind).toBe("analysis_done");

    // La transcripción no está configurada: se avisa y la IA lo sabe.
    expect(row.transcript!.status).toBe("skipped");
    expect(row.result!.limitations.join(" ")).toMatch(/transcripción/);
    const prompt = JSON.stringify(stub.calls.find((c) => c.name === "evaluate")!.body);
    expect(prompt).toContain("No asumas qué se dice");
  });

  it("limita el timeline del plan Free desde el servidor", async () => {
    withAI();
    const user = await makeUser("free");
    const videoId = await uploadFile(user, video);
    await runAnalysis(await analyze(user, videoId));
    const detail = await videoDetail({ id: user, plan: "free" }, videoId);
    const segments = detail.analysis!.segments;
    expect(segments.filter((s) => !s.locked)).toHaveLength(3);
    expect(segments.filter((s) => s.locked).every((s) => s.observation === "" && s.recommendation === null)).toBe(true);
  });

  it("compara dos versiones y explica la diferencia", async () => {
    withAI();
    const user = await makeUser();
    const other = makeFixtureVideo({ audio: false });
    const a = await analyze(user, await uploadFile(user, video));
    const b = await analyze(user, await uploadFile(user, other));
    const comparison = await createComparison(user, { analysisAId: a, analysisBId: b });
    expect((await getComparison(user, comparison)).status).toBe("waiting");
    await runAnalysis(a);
    stub.handler = (c) => (c.name === "evaluate" ? evaluationReply(6, "1") : undefined);
    await runAnalysis(b);
    const done = await getComparison(user, comparison);
    expect(done.status).toBe("completed");
    expect(done.result!.winner).toBe("a");
    expect(done.result!.reasons.length).toBeGreaterThan(0);
  });
});
