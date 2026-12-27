import { describe, expect, it } from "vitest";
import { freshness } from "@/lib/freshness";
import { diffText, extractText, isRelevantToCreators, parseFeed } from "@/server/intelligence/adapters/content";
import { assertPublicUrl, assertRobotsAllow, isPublicAddress } from "@/server/intelligence/adapters/http";
import { aggregateHashtags, isoSeconds, normalizeUrl, parseTraffic, rotateNiches, type YouTubeVideo } from "@/server/intelligence/adapters/trends";
import { wantsAlert, type Alert, type Recipient } from "@/server/intelligence/alerts";
import { classifyTrend, type Observation } from "@/server/intelligence/classify";
import { matchTrend, rankTrends, type MatchContext, type TrendCandidate } from "@/server/intelligence/matching";
import { trendKey } from "@/server/intelligence/trends-sync";
import { assertCron, nextRun } from "@/server/queue/schedules";

const DAY = 86_400_000;
const now = new Date("2026-06-30T12:00:00Z");
const series = (values: number[], metric: Observation["metric"] = "mentions", stepDays = 1): Observation[] =>
  values.map((value, i) => ({ metric, value, observedAt: new Date(now.getTime() - (values.length - 1 - i) * stepDays * DAY) }));
const state = (obs: Observation[]) => classifyTrend(obs, now).state;

describe("clasificación de tendencias", () => {
  it("exige tres mediciones separadas por 48 horas", () => {
    expect(state([])).toBeNull();
    expect(state(series([10, 20]))).toBeNull();
    expect(state(series([10, 20, 40], "mentions", 0.5))).toBeNull();
    expect(classifyTrend(series([10, 20]), now).saturation.level).toBeNull();
  });
  it("distingue los cinco estados con reglas fijas", () => {
    expect(state(series([10, 13, 17, 22, 29]))).toBe("emerging");
    expect(state(series(Array.from({ length: 20 }, (_, i) => 100 * 1.05 ** i)))).toBe("growing");
    expect(state(series([100, 101, 99, 100, 101]))).toBe("popular");
    expect(state(series(Array.from({ length: 30 }, () => 100)))).toBe("saturated");
    expect(state(series([100, 80, 60, 45, 30]))).toBe("declining");
  });
  it("los totales acumulados se miden por ritmo diario: que el total suba no es crecer", () => {
    expect(state(series([1000, 2000, 3000, 4000, 5000, 6000], "views_total"))).toBe("popular");
    expect(state(series([1000, 3000, 4500, 5500, 6000, 6200], "views_total"))).toBe("declining");
  });
  it("en un ranking, bajar de número es subir", () => {
    expect(state(series([90, 80, 60, 40, 20], "rank"))).toBe("emerging");
  });
  it("explica con qué datos lo decidió", () => {
    expect(classifyTrend(series([10, 13, 17, 22, 29]), now).evidence).toMatchObject({ observations: 5, metric: "mentions", explanation: expect.stringMatching(/diario en videos distintos.*5 mediciones/) });
  });
});

const candidate = (over: Partial<TrendCandidate> = {}): TrendCandidate => ({
  id: "t", name: "Rutina en silencio", description: "", platform: "instagram_reels", category: "lifestyle_format", country: "AR", language: "es", niches: ["lifestyle"], state: "growing",
  evidence: { explanation: "", observations: 5, spanHours: 100, metric: "mentions", growthPerDayPct: 5, latestValue: 10 }, saturation: { level: "low", explanation: "" },
  sourceName: "x", sourceUrl: "https://x.com", reliability: "observation", lastVerifiedAt: now, ...over,
});
const context: MatchContext = { profile: { niches: ["lifestyle"], detectedCategory: "vlog", language: "es", hasSpeech: false, hasMusic: "yes", topic: "rutina" }, category: "lifestyle", platforms: ["instagram_reels"], market: "AR", goal: "views", creatorCategories: [] };

describe("compatibilidad con el video", () => {
  it("lo popular de otro nicho no se recomienda", () => {
    expect(matchTrend(candidate({ niches: ["fitness"], category: "transition", state: "popular" }), context, now)).toBeNull();
  });
  it("lo propio del mercado, el nicho y la plataforma es compatibilidad alta con razones", () => {
    const m = matchTrend(candidate(), context, now)!;
    expect(m.compatibility).toBe("high");
    expect(m.reasons.join(" ")).toMatch(/nicho.*plataforma.*Argentina.*en crecimiento/);
    expect(m.warnings).toEqual([]);
  });
  it("un audio que solo crece en Estados Unidos lleva la advertencia de mercado", () => {
    const m = matchTrend(candidate({ country: "US", category: "viral_audio" }), { ...context, profile: { ...context.profile, hasSpeech: true } }, now)!;
    expect(m.warnings.join(" ")).toMatch(/Estados Unidos y no hay datos de Argentina/);
    expect(m.warnings.join(" ")).toMatch(/tiene voz/);
    expect(m.compatibility).not.toBe("high");
  });
  it("penaliza lo saturado y lo viejo, y ordena por compatibilidad", () => {
    const ranked = rankTrends([candidate({ id: "sat", state: "saturated" }), candidate({ id: "old", lastVerifiedAt: new Date(now.getTime() - 40 * DAY) }), candidate({ id: "ok" })], context, 8, now);
    expect(ranked[0].trendId).toBe("ok");
    expect(ranked.find((r) => r.trendId === "sat")!.warnings.join(" ")).toMatch(/saturada/);
  });
});

describe("frescura", () => {
  it("un audio envejece antes que una guía oficial", () => {
    const date = new Date(now.getTime() - 12 * DAY);
    expect(freshness(date, "viral_audio", now)).toMatchObject({ level: "stale", days: 12 });
    expect(freshness(date, "signal", now)).toMatchObject({ level: "fresh", warning: null });
  });
});

describe("alertas", () => {
  const person: Recipient = { userId: "u", kinds: ["trend_niche", "platform_change"], platforms: ["tiktok"], categories: ["food"], market: "AR" };
  const alert: Alert = { kind: "trend_niche", title: "", body: "", href: "", dedupeKey: "", platforms: ["tiktok"], niches: ["food"], country: "AR" };
  it("respeta tipo, plataforma, nicho y mercado", () => {
    expect(wantsAlert(person, alert)).toBe(true);
    expect(wantsAlert(person, { ...alert, country: "GLOBAL" })).toBe(true);
    for (const over of [{ kind: "opportunity" as const }, { platforms: ["youtube_shorts" as const] }, { niches: ["travel" as const] }, { country: "US" }]) expect(wantsAlert(person, { ...alert, ...over })).toBe(false);
  });
});

describe("lectura de fuentes", () => {
  it("ignora menús y cambios de fecha o contadores", () => {
    const html = (d: string, n: string) => `<body><nav>${n}</nav><main><p>Publicado el ${d} de marzo</p><p>El sistema considera las interacciones.</p></main></body>`;
    expect(extractText(html("3", "Menú"))).toBe(extractText(html("3", "Otro menú")));
    expect(diffText(extractText(html("3", "")), extractText(html("14", ""))).meaningful).toBe(false);
    expect(diffText("a", "a\nEsta es una regla completamente nueva sobre la elegibilidad del contenido.").added).toHaveLength(1);
  });
  it("lee RSS y Atom", () => {
    expect(parseFeed(`<rss><channel><item><title><![CDATA[Uno &amp; dos]]></title><link>https://a.com/1</link><pubDate>Mon, 01 Jun 2026 10:00:00 GMT</pubDate></item></channel></rss>`)[0]).toMatchObject({ title: "Uno & dos", url: "https://a.com/1" });
    expect(parseFeed(`<feed><entry><id>x</id><title>Atom</title><link rel="self" href="https://a.com/s"/><link rel="alternate" href="https://a.com/2"/><updated>2026-06-01T00:00:00Z</updated></entry></feed>`)[0]).toMatchObject({ id: "x", url: "https://a.com/2" });
    expect(() => parseFeed("<html></html>")).toThrow(/feed/);
    expect(isRelevantToCreators("Quarterly earnings")).toBe(false);
  });
  it("bloquea redes privadas en todas sus formas", () => {
    for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.20.1.1", "192.168.0.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) expect(isPublicAddress(ip), ip).toBe(false);
    for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) expect(isPublicAddress(ip), ip).toBe(true);
    for (const url of ["file:///etc/passwd", "ftp://a.com", "https://u:p@a.com", "http://db.internal/"]) expect(() => assertPublicUrl(url), url).toThrow();
  });
  it("respeta robots.txt", async () => {
    const robots = (text: string, status = 200) => async (url: string) => ({ status, url, text, contentType: "", etag: null, lastModified: null });
    await expect(assertRobotsAllow("https://a.com/x", robots("User-agent: *\nDisallow: /x"))).rejects.toThrow(/robots/);
    await expect(assertRobotsAllow("https://a.com/y", robots("User-agent: *\nDisallow: /x"))).resolves.toBeUndefined();
    await expect(assertRobotsAllow("https://a.com/y", robots("", 404))).resolves.toBeUndefined();
    await expect(assertRobotsAllow("https://a.com/y", robots("", 503))).rejects.toThrow();
  });
});

describe("tendencias de YouTube y Google", () => {
  const video = (id: string, channelId: string, title: string, duration = "PT30S"): YouTubeVideo => ({ id, snippet: { title, channelId, description: "" }, statistics: { viewCount: 10 }, contentDetails: { duration } });
  it("un tema necesita tres canales distintos y videos cortos", () => {
    const videos = [video("1", "a", "#mate #shorts"), video("2", "b", "#Mate"), video("3", "c", "ricos #mate"), video("4", "a", "#solo"), video("5", "a", "#solo"), video("6", "a", "#solo"), video("7", "d", "#largo", "PT10M"), video("8", "e", "#largo", "PT10M"), video("9", "f", "#largo", "PT10M")];
    const topics = aggregateHashtags(videos, "food", "AR", "es");
    expect(topics.map((t) => [t.name, t.observation!.value])).toEqual([["#mate", 3]]);
  });
  it("interpreta duraciones, tráfico y rota nichos sin repetir seguido", () => {
    expect([isoSeconds("PT1M5S"), isoSeconds("PT2H"), isoSeconds("P0D")]).toEqual([65, 7200, 0]);
    expect([parseTraffic("2,000+"), parseTraffic("50K+"), parseTraffic("1M+"), parseTraffic("")]).toEqual([2000, 50_000, 1_000_000, null]);
    expect(rotateNiches(now)).not.toEqual(rotateNiches(new Date(now.getTime() + 6 * 3_600_000)));
    expect(normalizeUrl("https://www.a.com/x/?utm=1")).toBe(normalizeUrl("http://a.com/x"));
  });
  it("la clave de duplicados ignora mayúsculas, tildes y signos", () => {
    const base = { platform: "tiktok" as const, country: "AR", category: "meme" as const };
    expect(trendKey({ ...base, name: "¡Qué día!" })).toBe(trendKey({ ...base, name: "que dia" }));
    expect(trendKey({ ...base, name: "x" })).not.toBe(trendKey({ ...base, country: "US", name: "x" }));
  });
});

describe("horarios", () => {
  it("valida la expresión y calcula en hora de Argentina", () => {
    const tz = "America/Argentina/Buenos_Aires";
    expect(nextRun("17 6 * * *", tz, now).toISOString()).toBe("2026-07-01T09:17:00.000Z");
    for (const bad of ["cada tanto", "* * * * *", "0 25 * * *", "0 0 * * * *"]) expect(() => assertCron(bad, tz), bad).toThrow();
    expect(() => assertCron("0 */6 * * *", tz)).not.toThrow();
  });
});
