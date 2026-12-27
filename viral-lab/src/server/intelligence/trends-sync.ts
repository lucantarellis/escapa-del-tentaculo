import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { SINGLE_PLATFORMS, TREND_CATEGORIES, TREND_STATES, marketLabel, type SinglePlatform } from "@/lib/domain";
import { aiProvider } from "@/server/ai";
import type { AIProvider } from "@/server/ai/types";
import { db, schema } from "@/server/db";
import { env } from "@/server/env";
import { fetchPublic, type FetchDocument } from "./adapters/http";
import { googleTrends, researchFormats, rotateNiches, youtubeShorts, type TrendInput } from "./adapters/trends";
import { sendAlerts, type Alert } from "./alerts";
import { classifyTrend } from "./classify";
import type { RunDetail, RunReport } from "./runs";

const { trendObservations, trends } = schema;
type Trend = typeof trends.$inferSelect;

export const normalizeName = (name: string) =>
  name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9ñ]+/g, " ").trim();

export const trendKey = (t: Pick<TrendInput, "platform" | "country" | "category" | "name">) => [t.platform, t.country, t.category, normalizeName(t.name)].join("|");

const HOUR = 3_600_000;

/** Alta o actualización de una tendencia con su medición. Es el único lugar que decide su estado, siempre con las reglas fijas. */
export async function upsertTrend(input: TrendInput, now = new Date()): Promise<{ trend: Trend; isNew: boolean; previousState: Trend["state"] }> {
  const key = trendKey(input);
  return db().transaction(async (tx) => {
    const [existing] = await tx.select().from(trends).where(eq(trends.dedupeKey, key)).for("update");
    let row: Trend;
    if (existing) {
      const niches = [...new Set([...existing.niches, ...input.niches])];
      // Una investigación de IA no pisa lo que cargó una persona o midió una API.
      const keepText = input.reliability === "hypothesis" && existing.reliability !== "hypothesis";
      [row] = await tx.update(trends).set({
        niches, lastVerifiedAt: now, status: "active",
        ...(!keepText && {
          description: input.description, sourceName: input.sourceName, sourceUrl: input.sourceUrl, reliability: input.reliability, origin: input.origin,
          examples: input.examples?.length ? input.examples : existing.examples,
          audience: input.audience ?? existing.audience, recommendation: input.recommendation ?? existing.recommendation, city: input.city ?? existing.city,
        }),
      }).where(eq(trends.id, existing.id)).returning();
    } else {
      const empty = classifyTrend([], now);
      const { observation: _observation, ...fields } = input;
      [row] = await tx.insert(trends).values({ ...fields, dedupeKey: key, evidence: empty.evidence, saturation: empty.saturation, detectedAt: now, lastVerifiedAt: now }).returning();
    }
    if (input.observation) {
      const [last] = await tx.select().from(trendObservations)
        .where(and(eq(trendObservations.trendId, row.id), eq(trendObservations.metric, input.observation.metric)))
        .orderBy(desc(trendObservations.observedAt)).limit(1);
      // Dos lecturas en la misma hora son la misma medición.
      if (!last || Math.abs(now.getTime() - last.observedAt.getTime()) >= HOUR) {
        await tx.insert(trendObservations).values({ trendId: row.id, ...input.observation, observedAt: now });
      }
    }
    const observations = await tx.select().from(trendObservations).where(eq(trendObservations.trendId, row.id));
    [row] = await tx.update(trends).set(classifyTrend(observations, now)).where(eq(trends.id, row.id)).returning();
    return { trend: row, isNew: !existing, previousState: existing?.state ?? null };
  });
}

export async function ingestTrends(inputs: TrendInput[], now = new Date()): Promise<{ created: number; updated: number }> {
  const alerts: Alert[] = [];
  let created = 0;
  for (const input of inputs) {
    const { trend, isNew, previousState } = await upsertTrend(input, now);
    if (isNew) created++;
    const alert = trendAlert(trend, isNew, previousState);
    if (alert) alerts.push(alert);
  }
  await sendAlerts(alerts);
  return { created, updated: inputs.length - created };
}

function trendAlert(trend: Trend, isNew: boolean, previous: Trend["state"]): Alert | null {
  if (!trend.niches.length) return null;
  const platforms = (SINGLE_PLATFORMS as string[]).includes(trend.platform) ? [trend.platform as SinglePlatform] : [];
  const base = { platforms, niches: trend.niches, country: trend.country, href: `/intelligence/trends/${trend.id}` };
  const place = marketLabel(trend.country);
  if (trend.state && trend.state !== previous && trend.state === "emerging") {
    return { ...base, kind: "opportunity", title: `Oportunidad: ${trend.name}`, body: `${trend.evidence.explanation} Todavía hay poca saturación (${place}).`, dedupeKey: `trend:${trend.id}:emerging` };
  }
  if (trend.state && trend.state !== previous && trend.state === "growing") {
    return { ...base, kind: "trend_growing", title: `Está creciendo: ${trend.name}`, body: `${trend.evidence.explanation} (${place})`, dedupeKey: `trend:${trend.id}:growing` };
  }
  return isNew ? { ...base, kind: "trend_niche", title: `Nueva en tu nicho: ${trend.name}`, body: `${TREND_CATEGORIES[trend.category]} en ${place}. ${trend.description}`.slice(0, 280), dedupeKey: `trend:${trend.id}:new` } : null;
}

/** El estado depende también del paso del tiempo, así que se recalcula aunque no haya mediciones nuevas. */
export async function reclassifyAll(now = new Date()): Promise<number> {
  const rows = await db().query.trends.findMany({ where: eq(trends.status, "active"), with: { observations: true } });
  let changed = 0;
  for (const row of rows) {
    const next = classifyTrend(row.observations, now);
    if (next.state === row.state && next.evidence.explanation === row.evidence.explanation && next.saturation.level === row.saturation.level) continue;
    await db().update(trends).set(next).where(eq(trends.id, row.id));
    if (next.state !== row.state) changed++;
  }
  return changed;
}

/** Mercados que alguien usa. Argentina va siempre: es el mercado inicial. */
export async function activeMarkets(): Promise<string[]> {
  const rows = await db().selectDistinct({ market: schema.creatorProfiles.market }).from(schema.creatorProfiles);
  return [...new Set(["AR", ...rows.map((r) => r.market)])];
}

export interface TrendsSyncDeps { fetchDocument?: FetchDocument; now?: Date; markets?: string[] }

export async function syncTrends({ fetchDocument = fetchPublic, now = new Date(), markets }: TrendsSyncDeps = {}): Promise<RunReport> {
  const list = markets ?? await activeMarkets();
  const details: RunDetail[] = [];
  let created = 0, updated = 0;
  const take = async (item: string, work: () => Promise<TrendInput[]>) => {
    try {
      const found = await work();
      const result = await ingestTrends(found, now);
      created += result.created;
      updated += result.updated;
      details.push({ item, ok: true, message: `${found.length} ${found.length === 1 ? "tendencia" : "tendencias"}, ${result.created} nuevas` });
    } catch (error) {
      details.push({ item, ok: false, message: error instanceof Error ? error.message : "Error desconocido" });
    }
  };
  for (const market of list) {
    await take(`Google Trends · ${marketLabel(market)}`, () => googleTrends(market, fetchDocument));
    if (env().YOUTUBE_API_KEY) await take(`YouTube Shorts · ${marketLabel(market)}`, () => youtubeShorts(market, rotateNiches(now)));
  }
  const moved = await reclassifyAll(now);
  const missing = env().YOUTUBE_API_KEY ? "" : " YouTube no está conectado (falta YOUTUBE_API_KEY).";
  return { summary: `${created} nuevas, ${updated} actualizadas, ${moved} cambiaron de estado.${missing}`, details };
}

export async function syncFormats({ ai = aiProvider(), now = new Date(), markets }: { ai?: AIProvider | null; now?: Date; markets?: string[] } = {}): Promise<RunReport> {
  if (!ai?.researchWeb) {
    return { summary: "Sin ejecutar: hace falta un proveedor de IA con búsqueda web verificable (Anthropic).", details: [], skipped: true };
  }
  const details: RunDetail[] = [];
  let created = 0, updated = 0;
  for (const market of markets ?? await activeMarkets()) {
    try {
      const { trends: found, discarded } = await researchFormats(ai, market, now);
      const result = await ingestTrends(found, now);
      created += result.created;
      updated += result.updated;
      details.push({ item: marketLabel(market), ok: true, message: `${found.length} con fuente verificada${discarded ? `, ${discarded} descartadas por no tenerla` : ""}` });
    } catch (error) {
      details.push({ item: marketLabel(market), ok: false, message: error instanceof Error ? error.message : "Error desconocido" });
    }
  }
  return { summary: `${created} nuevas y ${updated} actualizadas, todas marcadas como hipótesis hasta medirlas o revisarlas.`, details };
}

export async function retireOldTrends(days = 60, now = new Date()): Promise<number> {
  const old = await db().update(trends).set({ status: "obsolete" })
    .where(and(eq(trends.status, "active"), lt(trends.lastVerifiedAt, new Date(now.getTime() - days * 86_400_000)))).returning({ id: trends.id });
  return old.length;
}

export async function trendObservationsOf(ids: string[]) {
  return ids.length ? db().query.trendObservations.findMany({ where: inArray(trendObservations.trendId, ids), orderBy: trendObservations.observedAt }) : [];
}

export const stateLabel = (state: Trend["state"]) => (state ? TREND_STATES[state] : "Sin datos suficientes");
