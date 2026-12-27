import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAnthropicProvider } from "@/server/ai/providers/anthropic";
import { closeDb, db, schema } from "@/server/db";
import { BlockedByRobots, type FetchDocument } from "@/server/intelligence/adapters/http";
import type { TrendInput } from "@/server/intelligence/adapters/trends";
import { recordRun } from "@/server/intelligence/runs";
import { seedKnowledge } from "@/server/intelligence/seed";
import { syncSources } from "@/server/intelligence/sources-sync";
import { ingestTrends, syncFormats, syncTrends, upsertTrend } from "@/server/intelligence/trends-sync";
import { runWeeklyReports } from "@/server/intelligence/weekly";
import { activateVersion, addManualChange, createDraft, createSource, importTrends, reviewChange, updateDraft } from "@/server/services/admin";
import { listTrends, opportunities, reportsFor, trendFilterSchema } from "@/server/services/intelligence";
import { listNotifications } from "@/server/services/notifications";
import { saveAlertPreferences, saveProfile } from "@/server/services/profile";
import { startAnthropicStub, type Stub } from "../helpers/anthropic-stub";
import { makeUser, setEnv } from "../helpers/factory";

let stub: Stub;
beforeAll(async () => {
  await seedKnowledge();
  await db().update(schema.sources).set({ enabled: false });
  stub = await startAnthropicStub();
});
afterAll(async () => {
  await stub.close();
  await closeDb();
});

const page = (paragraph: string) => `<html><body><nav>Menú</nav><main><h1>Cómo recomendamos</h1><p>${"Texto estable de la documentación oficial. ".repeat(8)}</p><p>${paragraph}</p></main></body></html>`;
const web = (pages: Record<string, string | number>): FetchDocument => async (url) => {
  const hit = pages[url] ?? (url.endsWith("/robots.txt") ? "" : 404);
  return { status: typeof hit === "number" ? hit : 200, url, text: typeof hit === "number" ? "" : hit, contentType: "text/html", etag: null, lastModified: null };
};
const HOUR = 3_600_000;
const trend = (over: Partial<TrendInput> = {}): TrendInput => ({
  name: "Un día en…", description: "Rutina contada en planos cortos.", platform: "tiktok", category: "lifestyle_format", country: "AR", language: "es", niches: ["lifestyle"],
  origin: "manual", sourceName: "Observación propia", sourceUrl: "https://example.com/a", reliability: "observation", ...over,
});

describe("fuentes", () => {
  it("guarda la primera lectura como base, detecta el cambio real una sola vez y marca las señales para revisar", async () => {
    const source = await createSource({ name: "Doc de prueba", url: "https://docs.example.com/ranking", platform: "tiktok", type: "support", reliability: "official", adapter: "webpage", notes: "" });
    const url = source.url;
    await db().update(schema.platformSignals).set({ sourceId: source.id, status: "active" }).where(eq(schema.platformSignals.slug, "tt-watch"));
    const run = (text: string) => syncSources({ sourceId: source.id, ai: null, fetchDocument: web({ [url]: page(text) }) });
    const changes = () => db().query.platformChanges.findMany({ where: eq(schema.platformChanges.sourceId, source.id) });

    await run("La duración mínima recomendada es de quince segundos para todos los videos.");
    expect(await changes()).toHaveLength(0);
    await run("La duración mínima recomendada es de quince segundos para todos los videos.");
    expect(await changes()).toHaveLength(0);
    await run("Ahora los videos con marcas de agua dejan de mostrarse en las recomendaciones a cuentas nuevas.");
    await run("Ahora los videos con marcas de agua dejan de mostrarse en las recomendaciones a cuentas nuevas.");
    const found = await changes();
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ status: "pending", proposal: null, reliability: "official" });
    expect(found[0].excerpt).toContain("+ Ahora los videos con marcas de agua");
    const signal = await db().query.platformSignals.findFirst({ where: eq(schema.platformSignals.slug, "tt-watch") });
    expect(signal!.status).toBe("needs_review");
  });

  it("respeta robots.txt y registra los errores de cada fuente sin frenar a las demás", async () => {
    const a = await createSource({ name: "Bloqueada", url: "https://no.example.com/x", platform: "instagram_reels", type: "support", reliability: "official", adapter: "webpage", notes: "" });
    const b = await createSource({ name: "Caída", url: "https://down.example.com/x", platform: "instagram_reels", type: "support", reliability: "official", adapter: "webpage", notes: "" });
    const report = await syncSources({ ai: null, fetchDocument: web({ "https://no.example.com/robots.txt": "User-agent: *\nDisallow: /", "https://down.example.com/x": 500 }) });
    expect(report.details.find((d) => d.item === "Bloqueada")!.message).toBe(new BlockedByRobots().message);
    const rows = await db().query.sources.findMany();
    expect(rows.find((r) => r.id === a.id)!.availability).toBe("blocked");
    expect(rows.find((r) => r.id === b.id)).toMatchObject({ availability: "error", consecutiveErrors: 1 });
  });

  it("lee un feed, filtra lo irrelevante y no duplica", async () => {
    const source = await createSource({ name: "Feed", url: "https://feed.example.com/rss", platform: "instagram_reels", type: "newsroom", reliability: "official", adapter: "rss", notes: "" });
    const now = new Date().toUTCString();
    const xml = `<rss version="2.0"><channel><item><title>New Reels ranking signals</title><link>https://feed.example.com/1</link><guid>1</guid><pubDate>${now}</pubDate><description>Changes to recommendations</description></item><item><title>Quarterly earnings call</title><link>https://feed.example.com/2</link><guid>2</guid><pubDate>${now}</pubDate><description>Financial results</description></item></channel></rss>`;
    const deps = { sourceId: source.id, ai: null, fetchDocument: web({ [source.url]: xml }) };
    await syncSources(deps);
    await syncSources(deps);
    const found = await db().query.platformChanges.findMany({ where: eq(schema.platformChanges.sourceId, source.id) });
    expect(found.map((f) => f.title)).toEqual(["New Reels ranking signals"]);
  });

  it("no acepta direcciones de red privada", async () => {
    for (const url of ["http://127.0.0.1/x", "http://169.254.169.254/latest", "http://localhost/x", "http://[::1]/"]) {
      await expect(createSource({ name: "Interna", url, platform: "all", type: "other", reliability: "secondary", adapter: "webpage", notes: "" })).rejects.toThrow(/red privada/);
    }
  });
});

describe("revisión de cambios y versiones", () => {
  it("nada se aplica hasta aprobarlo; al aprobar, retira señales, crea un borrador y avisa", async () => {
    const admin = await makeUser("business", "admin");
    const person = await makeUser();
    const source = await createSource({ name: "Manual IG", url: "https://ig.example.com", platform: "instagram_reels", type: "creators", reliability: "official", adapter: "manual", notes: "" });
    await addManualChange(source.id, { title: "Nueva duración máxima para recomendaciones", summary: "Los reels de hasta 5 minutos pasan a ser elegibles.", url: "https://ig.example.com/post", publishedAt: null });
    await expect(addManualChange(source.id, { title: "Nueva duración máxima para recomendaciones", summary: "Los reels de hasta 5 minutos pasan a ser elegibles.", url: "https://ig.example.com/post", publishedAt: null })).rejects.toThrow(/ya estaba/);
    const change = (await db().query.platformChanges.findFirst({ where: eq(schema.platformChanges.sourceId, source.id) }))!;
    const signal = (await db().query.platformSignals.findFirst({ where: eq(schema.platformSignals.slug, "ig-elig-duration") }))!;
    expect(signal.status).not.toBe("obsolete");

    await reviewChange(change.id, admin, { action: "approve", note: "", newSignals: [], obsoleteSignalIds: [signal.id] });
    expect((await db().query.platformSignals.findFirst({ where: eq(schema.platformSignals.id, signal.id) }))!.status).toBe("obsolete");
    const versions = await db().query.scoringVersions.findMany({ where: eq(schema.scoringVersions.platform, "instagram_reels") });
    expect(versions.map((v) => [v.version, v.status]).sort()).toEqual([["1.0", "active"], ["1.1", "draft"]]);
    const kinds = (await listNotifications(person)).items.map((n) => n.kind);
    expect(kinds).toContain("eligibility_change");
    expect(kinds).toContain("obsolete");
    await expect(reviewChange(change.id, admin, { action: "approve", note: "", newSignals: [], obsoleteSignalIds: [] })).rejects.toThrow(/ya fue revisado/);
  });

  it("valida los pesos antes de activar una versión y deja una sola activa", async () => {
    const draft = await createDraft("tiktok", "admin");
    await expect(activateVersion(draft.id)).rejects.toThrow(/explicá/);
    const base = { ...draft.weights.base, retention: 40 };
    await expect(updateDraft(draft.id, { base, changelog: "Más peso a la retención." })).rejects.toThrow(/sumar 100/);
    await updateDraft(draft.id, { base: { ...draft.weights.base, retention: 20, cta: 5 }, changelog: "Más peso a la retención y menos al CTA." });
    await activateVersion(draft.id);
    const rows = await db().query.scoringVersions.findMany({ where: eq(schema.scoringVersions.platform, "tiktok") });
    expect(rows.filter((r) => r.status === "active").map((r) => r.version)).toEqual(["1.1"]);
    expect(rows.find((r) => r.id === draft.id)!.changedCategories.sort()).toEqual(["cta", "retention"]);
  });
});

describe("tendencias", () => {
  it("no clasifica sin datos suficientes y sí cuando hay mediciones", async () => {
    const start = Date.now() - 6 * 24 * HOUR;
    const base = trend({ name: "Antes y después rápido" });
    const first = await upsertTrend({ ...base, observation: { metric: "mentions", value: 10 } }, new Date(start));
    expect(first.trend.state).toBeNull();
    expect(first.trend.evidence.explanation).toMatch(/Hacen falta/);
    let last = first;
    for (let i = 1; i <= 6; i++) last = await upsertTrend({ ...base, observation: { metric: "mentions", value: 10 * 1.4 ** i } }, new Date(start + i * 24 * HOUR));
    expect(last.trend.id).toBe(first.trend.id);
    expect(last.trend.state).toBe("emerging");
    expect(last.trend.saturation.level).toBe("low");
    expect(last.trend.evidence.explanation).toMatch(/mediciones a lo largo de 6 días/);
  });

  it("avisa solo a quien le corresponde por nicho, mercado y preferencias", async () => {
    const [match, otherNiche, otherMarket, muted] = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser()]);
    await saveProfile(match, { contentCategories: ["food"], market: "AR" });
    await saveProfile(otherNiche, { contentCategories: ["travel"], market: "AR" });
    await saveProfile(otherMarket, { contentCategories: ["food"], market: "MX" });
    await saveProfile(muted, { contentCategories: ["food"], market: "AR" });
    await saveAlertPreferences(muted, { kinds: ["platform_change"], platforms: ["tiktok"], categories: [] });
    const input = trend({ name: "Receta en una sartén", niches: ["food"] });
    await ingestTrends([input]);
    await ingestTrends([input]);
    const has = async (id: string) => (await listNotifications(id)).items.filter((n) => n.title.includes("Receta en una sartén")).length;
    expect(await Promise.all([match, otherNiche, otherMarket, muted].map(has))).toEqual([1, 0, 0, 0]);
  });

  it("filtra por mercado y separa lo global de lo local", async () => {
    await ingestTrends([trend({ name: "Solo en Estados Unidos", country: "US" }), trend({ name: "En todas partes", country: "GLOBAL" }), trend({ name: "Bien de acá", country: "AR" })]);
    const names = async (filter: object) => (await listTrends({ ...trendFilterSchema.parse(filter), market: "AR" })).map((t) => t.name);
    expect(await names({})).toEqual(expect.arrayContaining(["En todas partes", "Bien de acá"]));
    expect(await names({})).not.toContain("Solo en Estados Unidos");
    expect(await names({ scope: "local" })).not.toContain("En todas partes");
    expect(await names({ scope: "all" })).toContain("Solo en Estados Unidos");
    expect(await names({ niche: "travel" })).toEqual([]);
  });

  it("importa por CSV e informa cada fila inválida", async () => {
    const csv = "nombre;descripcion;plataforma;categoria;pais;nichos;fuente;url;metrica;valor\nAudio lento;Un audio que se usa para mostrar procesos.;TikTok;Audios virales;AR;Lifestyle|Gastronomía;Creative Center;https://ads.tiktok.com/x;usos;12.500\nSin país;Texto de ejemplo largo;TikTok;Memes;ZZ;;Algo;https://a.com;;\n";
    const result = await importTrends(csv);
    expect(result.created).toBe(1);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].line).toBe(3);
  });

  it("registra Google Trends y deja constancia cuando el feed falla", async () => {
    const xml = `<?xml version="1.0"?><rss xmlns:ht="https://trends.google.com/trending/rss" version="2.0"><channel><item><title>feria del libro</title><ht:approx_traffic>2,000+</ht:approx_traffic><link>https://trends.google.com</link><ht:news_item><ht:news_item_title>Abre la feria</ht:news_item_title><ht:news_item_url>https://diario.example.com/n</ht:news_item_url></ht:news_item></item></channel></rss>`;
    const ok = await syncTrends({ markets: ["AR"], fetchDocument: async (url) => ({ status: 200, url, text: xml, contentType: "", etag: null, lastModified: null }) });
    expect(ok.details[0].ok).toBe(true);
    expect(ok.summary).toMatch(/YouTube no está conectado/);
    const row = (await listTrends({ market: "AR", q: "feria del libro" }))[0];
    expect(row).toMatchObject({ platform: "web", reliability: "observation", state: null });

    const run = () => recordRun("intel.trends.sync", { trigger: "schedule", attempt: 1, lastAttempt: true }, () => syncTrends({ markets: ["AR"], fetchDocument: async () => { throw new Error("sin red"); } }));
    await expect(run()).rejects.toThrow("sin red");
    const last = await db().query.jobRuns.findFirst({ orderBy: (r, { desc }) => desc(r.startedAt) });
    expect(last).toMatchObject({ status: "failed", trigger: "schedule" });
  });

  it("descarta lo que la IA dice haber leído en páginas que el buscador no devolvió", async () => {
    setEnv({ ANTHROPIC_API_KEY: "clave-de-prueba", ANTHROPIC_BASE_URL: stub.url });
    const real = createAnthropicProvider();
    const item = (name: string, sourceUrl: string) => ({ name, description: "Formato en uso.", platform: "tiktok" as const, category: "editing_style" as const, scope: "market" as const, niches: ["vlog" as const], audience: null, howToUse: "Probalo en la apertura.", sourceUrl, publishedAt: null });
    const ai = {
      ...real,
      researchWeb: async () => ({ data: { trends: [item("Con fuente", "https://www.revista.example.com/nota/"), item("Inventada", "https://no-existe.example.com")] }, model: "x", usage: { inputTokens: 0, outputTokens: 0 }, visited: [{ url: "https://revista.example.com/nota", title: "Revista" }] }),
    } as unknown as typeof real;
    const report = await syncFormats({ ai, markets: ["AR"] });
    expect(report.details[0].message).toMatch(/1 con fuente verificada, 1 descartadas/);
    const rows = await listTrends({ market: "AR", category: "editing_style" });
    expect(rows.map((r) => [r.name, r.reliability, r.state])).toEqual([["Con fuente", "hypothesis", null]]);
  });

  it("propone oportunidades solo con perfil y datos", async () => {
    const person = await makeUser();
    expect((await opportunities(person)).reason).toBe("no_profile");
    await saveProfile(person, { contentCategories: ["lifestyle"], platforms: ["tiktok"], market: "AR" });
    const found = await opportunities(person);
    expect(found.items.map((i) => i.trend.name)).toContain("Antes y después rápido");
    await saveProfile(person, { contentCategories: ["motherhood"] });
    expect((await opportunities(person)).reason).toBe("no_data");
  });

  it("arma el informe semanal con lo que hay en la base e informa los huecos", async () => {
    await runWeeklyReports();
    await runWeeklyReports();
    const reports = await reportsFor("AR");
    expect(reports).toHaveLength(1);
    expect(reports[0].content.newTrends.map((t) => t.name)).toContain("Bien de acá");
    expect(reports[0].content.gaps.join(" ")).toMatch(/YouTube Data API sin conectar/);
  });
});
