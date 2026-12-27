import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  CONTENT_CATEGORY_KEYS, EVALUATED_CATEGORIES, GLOBAL_MARKET, MARKET_KEYS, RELIABILITY_KEYS, SIGNAL_KIND_KEYS, SINGLE_PLATFORMS,
  TREND_CATEGORIES, TREND_CATEGORY_KEYS, TREND_PLATFORMS, TREND_PLATFORM_KEYS, CONTENT_CATEGORIES,
  type ContentCategory, type EvaluatedCategory, type Platform, type Reliability, type SignalKind, type SinglePlatform, type TrendCategory, type TrendPlatform,
} from "@/lib/domain";
import { parseCsv, parseLooseNumber } from "@/lib/csv";
import type { PlanId } from "@/lib/plans";
import type { ScoringWeights } from "@/lib/types";
import { db, schema, type Tx } from "@/server/db";
import { AppError, notFound } from "@/server/errors";
import { assertPublicUrl } from "@/server/intelligence/adapters/http";
import type { TrendInput } from "@/server/intelligence/adapters/trends";
import { sendAlerts, type Alert } from "@/server/intelligence/alerts";
import { registerChange } from "@/server/intelligence/sources-sync";
import { ingestTrends, normalizeName } from "@/server/intelligence/trends-sync";
import { enqueue } from "@/server/queue";
import { SCHEDULED_JOBS } from "@/server/queue/jobs";
import { applySchedule, assertCron } from "@/server/queue/schedules";
import { assertValidWeights } from "@/server/scoring/weights";

const { jobRuns, jobSchedules, platformChanges, platformSignals, scoringVersions, sources, trends, user } = schema;
const oneOf = <T extends string>(keys: readonly T[]) => z.enum(keys as [T, ...T[]]);
const httpUrl = z.url({ protocol: /^https?$/, error: "El enlace no es válido." });
const slugify = (v: string) => normalizeName(v).replace(/ñ/g, "n").replace(/\s+/g, "-").slice(0, 60);

/* ---------------------------------- Fuentes --------------------------------- */

export const sourceSchema = z.object({
  name: z.string().trim().min(3, "Poné un nombre de al menos 3 letras.").max(140),
  url: httpUrl,
  platform: oneOf<TrendPlatform | "all">([...TREND_PLATFORM_KEYS, "all"]),
  type: z.enum(["newsroom", "support", "guidelines", "creators", "business", "transparency", "report", "agency", "api", "feed", "other"]),
  reliability: oneOf<Reliability>(["official", "secondary", "observation"]),
  adapter: z.enum(["rss", "webpage", "manual"]),
  notes: z.string().trim().max(500),
});

export async function createSource(input: z.infer<typeof sourceSchema>) {
  assertPublicUrl(input.url);
  const [row] = await db().insert(sources).values({ ...input, slug: `${slugify(input.name)}-${Date.now().toString(36)}`, availability: input.adapter === "manual" ? "manual" : "unknown" }).returning();
  return row;
}

export async function updateSource(id: string, input: Partial<z.infer<typeof sourceSchema>> & { enabled?: boolean }) {
  if (input.url) assertPublicUrl(input.url);
  const before = await db().query.sources.findFirst({ where: eq(sources.id, id) });
  if (!before) throw notFound("La fuente");
  const moved = (input.url && input.url !== before.url) || (input.adapter && input.adapter !== before.adapter);
  const [row] = await db().update(sources).set({
    ...input, ...(moved && { etag: null, lastModified: null, consecutiveErrors: 0, lastError: null, availability: (input.adapter ?? before.adapter) === "manual" ? "manual" as const : "unknown" as const }),
  }).where(eq(sources.id, id)).returning();
  return row;
}

export const manualChangeSchema = z.object({
  title: z.string().trim().min(5, "Contá qué cambió en una frase.").max(300), summary: z.string().trim().min(10, "Sumá un resumen.").max(4000),
  url: httpUrl, publishedAt: z.coerce.date().nullable().default(null),
});

/** Alternativa para fuentes que no admiten lectura automática. Entra a revisión como cualquier otra novedad. */
export async function addManualChange(sourceId: string, input: z.infer<typeof manualChangeSchema>) {
  const source = await db().query.sources.findFirst({ where: eq(sources.id, sourceId) });
  if (!source) throw notFound("La fuente");
  const saved = await registerChange(source, { dedupeKey: `manual:${source.slug}:${slugify(input.title)}`, title: input.title, text: input.summary, excerpt: input.summary, url: input.url, publishedAt: input.publishedAt }, null);
  if (!saved) throw new AppError("duplicate", "Esa novedad ya estaba registrada.", 409);
  await db().update(sources).set({ lastCheckedAt: new Date(), lastChangedAt: new Date() }).where(eq(sources.id, sourceId));
}

/* ---------------------------------- Señales --------------------------------- */

export const signalSchema = z.object({
  platform: oneOf<SinglePlatform>(SINGLE_PLATFORMS), kind: oneOf<SignalKind>(SIGNAL_KIND_KEYS), title: z.string().trim().min(3).max(160), description: z.string().trim().min(10).max(1200),
  weightNote: z.string().trim().max(300).default("").transform((v) => v || "La plataforma no publica cuánto pesa."), sourceId: z.uuid({ error: "Elegí una fuente." }), effectiveFrom: z.coerce.date().nullable().default(null),
});

export async function createSignal(input: z.infer<typeof signalSchema>, exec: Tx | ReturnType<typeof db> = db()) {
  const source = await exec.query.sources.findFirst({ where: eq(sources.id, input.sourceId) });
  if (!source) throw notFound("La fuente");
  const [row] = await exec.insert(platformSignals).values({
    ...input, slug: `${slugify(input.title)}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, sourceName: source.name, sourceUrl: source.url, reliability: source.reliability,
    status: "active", verification: "admin", verifiedAt: new Date(),
  }).returning();
  return row;
}

export async function setSignalStatus(id: string, action: "confirm" | "obsolete") {
  const now = new Date();
  const [row] = await db().update(platformSignals)
    .set(action === "confirm" ? { status: "active", verification: "admin", verifiedAt: now, obsoleteAt: null } : { status: "obsolete", obsoleteAt: now })
    .where(eq(platformSignals.id, id)).returning();
  if (!row) throw notFound("La señal");
  if (action === "obsolete") await sendAlerts([obsoleteAlert(row)]);
  return row;
}

const obsoleteAlert = (s: typeof platformSignals.$inferSelect): Alert => ({
  kind: "obsolete", title: `Quedó obsoleta: ${s.title}`, body: "VIRAL LAB dejó de usar esta recomendación en los análisis nuevos.", href: `/intelligence/updates?platform=${s.platform}`, dedupeKey: `signal:${s.id}:obsolete`, platforms: [s.platform],
});

/* ---------------------------------- Cambios --------------------------------- */

export const reviewSchema = z.object({
  action: z.enum(["approve", "reject", "obsolete"]), note: z.string().trim().max(500).default(""),
  /** Qué partes de la propuesta se aplican. Nada se aplica solo. */
  newSignals: z.array(z.number().int().min(0)).default([]), obsoleteSignalIds: z.array(z.uuid()).default([]),
});

export async function reviewChange(id: string, reviewer: string, input: z.infer<typeof reviewSchema>) {
  const alerts: Alert[] = [];
  await db().transaction(async (tx) => {
    const [change] = await tx.select().from(platformChanges).where(eq(platformChanges.id, id)).for("update");
    if (!change) throw notFound("El cambio");
    if (input.action !== "obsolete" && change.status !== "pending") throw new AppError("already_reviewed", "Este cambio ya fue revisado.", 409);
    const status = { approve: "approved", reject: "rejected", obsolete: "obsolete" } as const;
    await tx.update(platformChanges).set({ status: status[input.action], reviewedAt: new Date(), reviewedBy: reviewer, reviewNote: input.note || null }).where(eq(platformChanges.id, id));
    if (input.action !== "approve") return;

    const affected = new Map<SinglePlatform, { ids: string[]; notes: string[] }>();
    const touch = (p: SinglePlatform, signalId: string, note: string) => {
      const entry = affected.get(p) ?? { ids: [], notes: [] };
      entry.ids.push(signalId);
      entry.notes.push(note);
      affected.set(p, entry);
    };
    const kinds = new Set<string>();
    for (const i of new Set(input.newSignals)) {
      const s = change.proposal?.newSignals[i];
      if (!s || !change.sourceId) continue;
      const row = await createSignal(signalSchema.parse({ ...s, sourceId: change.sourceId }), tx);
      await tx.update(platformSignals).set({ sourceUrl: change.sourceUrl }).where(eq(platformSignals.id, row.id));
      kinds.add(row.kind);
      touch(row.platform, row.id, `Se suma: ${row.title}.`);
    }
    if (input.obsoleteSignalIds.length) {
      const gone = await tx.update(platformSignals).set({ status: "obsolete", obsoleteAt: new Date() }).where(inArray(platformSignals.id, input.obsoleteSignalIds)).returning();
      for (const s of gone) {
        kinds.add(s.kind);
        touch(s.platform, s.id, `Se retira: ${s.title}.`);
        alerts.push(obsoleteAlert(s));
      }
    }
    // Un cambio de reglas deja un borrador de versión: los pesos solo cambian si alguien lo decide y lo activa.
    for (const [platform, { ids, notes }] of affected) {
      await draftVersion(tx, platform, { changelog: `${change.title}. ${notes.join(" ")}`, signalIds: ids, createdBy: reviewer });
    }
    const eligibility = kinds.has("eligibility");
    alerts.unshift({
      kind: eligibility ? "eligibility_change" : "platform_change", title: change.title, body: change.summary.slice(0, 280), href: "/intelligence/updates", dedupeKey: `change:${change.id}`,
      platforms: affected.size ? [...affected.keys()] : (SINGLE_PLATFORMS as string[]).includes(change.platform) ? [change.platform as SinglePlatform] : [],
    });
  });
  await sendAlerts(alerts);
}

/* ---------------------------- Versiones del scoring --------------------------- */

const compareVersions = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  return x[0] - y[0] || (x[1] ?? 0) - (y[1] ?? 0);
};

async function draftVersion(exec: Tx, platform: Platform, input: { changelog: string; signalIds: string[]; createdBy: string }) {
  const all = await exec.query.scoringVersions.findMany({ where: eq(scoringVersions.platform, platform) });
  const active = all.find((v) => v.status === "active");
  if (!active) throw new AppError("no_active_version", "Falta la versión inicial de scoring. Ejecutá la carga inicial (db:seed).", 409);
  const last = all.map((v) => v.version).sort(compareVersions).at(-1)!;
  const [major, minor] = last.split(".").map(Number);
  const [row] = await exec.insert(scoringVersions).values({ platform, version: `${major}.${(minor || 0) + 1}`, status: "draft", weights: active.weights, ...input }).returning();
  return row;
}

export async function createDraft(platform: Platform, createdBy: string) {
  return db().transaction((tx) => draftVersion(tx, platform, { changelog: "", signalIds: [], createdBy }));
}
export const draftSchema = z.object({ base: z.record(oneOf<EvaluatedCategory>(EVALUATED_CATEGORIES), z.number().min(0).max(100)), changelog: z.string().trim().min(10, "Explicá qué cambia y por qué.").max(1000) });

export async function updateDraft(id: string, input: z.infer<typeof draftSchema>) {
  const draft = await db().query.scoringVersions.findFirst({ where: eq(scoringVersions.id, id) });
  if (!draft) throw notFound("La versión");
  if (draft.status !== "draft") throw new AppError("not_draft", "Solo se editan borradores: las versiones activas y anteriores quedan como registro.", 409);
  const weights: ScoringWeights = { ...draft.weights, base: input.base as ScoringWeights["base"] };
  const problem = assertValidWeights(weights);
  if (problem) throw new AppError("bad_weights", problem);
  const active = await db().query.scoringVersions.findFirst({ where: and(eq(scoringVersions.platform, draft.platform), eq(scoringVersions.status, "active")) });
  const changedCategories = EVALUATED_CATEGORIES.filter((k) => Math.abs((active?.weights.base[k] ?? 0) - weights.base[k]) > 0.001);
  await db().update(scoringVersions).set({ weights, changelog: input.changelog, changedCategories }).where(eq(scoringVersions.id, id));
}

export async function activateVersion(id: string) {
  await db().transaction(async (tx) => {
    const [version] = await tx.select().from(scoringVersions).where(eq(scoringVersions.id, id)).for("update");
    if (!version) throw notFound("La versión");
    if (version.status === "active") throw new AppError("already_active", "Esa versión ya está activa.", 409);
    if (!version.changelog.trim()) throw new AppError("no_changelog", "Antes de activarla, explicá qué cambia y por qué.");
    const problem = assertValidWeights(version.weights);
    if (problem) throw new AppError("bad_weights", problem);
    await tx.update(scoringVersions).set({ status: "archived" }).where(and(eq(scoringVersions.platform, version.platform), eq(scoringVersions.status, "active")));
    await tx.update(scoringVersions).set({ status: "active", activatedAt: new Date() }).where(eq(scoringVersions.id, id));
  });
}

export async function deleteDraft(id: string) {
  const [row] = await db().delete(scoringVersions).where(and(eq(scoringVersions.id, id), eq(scoringVersions.status, "draft"))).returning({ id: scoringVersions.id });
  if (!row) throw new AppError("not_draft", "Solo se pueden descartar borradores.", 409);
}

/* --------------------------------- Tendencias -------------------------------- */

export const trendSchema = z.object({
  name: z.string().trim().min(2, "Poné un nombre.").max(160), description: z.string().trim().min(10, "Describila en una frase.").max(1000),
  platform: oneOf<TrendPlatform>(TREND_PLATFORM_KEYS), category: oneOf<TrendCategory>(TREND_CATEGORY_KEYS), country: oneOf([...MARKET_KEYS, GLOBAL_MARKET]),
  city: z.string().trim().max(80).default("").transform((v) => v || null), language: z.string().regex(/^[a-z]{2}$/, "Usá el código de dos letras del idioma.").default("es"),
  niches: z.array(oneOf<ContentCategory>(CONTENT_CATEGORY_KEYS)).max(6).default([]), sourceName: z.string().trim().min(2, "Indicá la fuente.").max(160), sourceUrl: httpUrl,
  reliability: oneOf<Reliability>(RELIABILITY_KEYS), audience: z.string().trim().max(300).default("").transform((v) => v || null), recommendation: z.string().trim().max(600).default("").transform((v) => v || null),
  metric: z.enum(["views_total", "searches", "mentions", "uses_total", "rank"]).nullable().default(null), value: z.number().positive().nullable().default(null),
});

const toInput = ({ metric, value, ...t }: z.infer<typeof trendSchema>): TrendInput => ({ ...t, origin: "manual", observation: metric && value ? { metric, value } : undefined });

export async function saveTrend(input: z.infer<typeof trendSchema>) {
  return ingestTrends([toInput(input)]);
}

export const TREND_CSV_COLUMNS = ["nombre", "descripcion", "plataforma", "categoria", "pais", "ciudad", "idioma", "nichos", "fuente", "url", "metrica", "valor", "audiencia", "recomendacion"] as const;
const byLabel = <T extends string>(labels: Record<T, string>) => {
  const map = new Map<string, T>();
  for (const [key, label] of Object.entries(labels) as [T, string][]) map.set(normalizeName(key), key).set(normalizeName(label), key);
  return (value: string) => map.get(normalizeName(value));
};
const METRICS: Record<string, "views_total" | "searches" | "mentions" | "uses_total" | "rank"> = { visualizaciones: "views_total", busquedas: "searches", menciones: "mentions", usos: "uses_total", ranking: "rank" };

export async function importTrends(csv: string) {
  const rows = parseCsv(csv);
  if (!rows.length) throw new AppError("empty_csv", "El archivo no tiene filas.");
  if (rows.length > 500) throw new AppError("too_many_rows", "Importá hasta 500 filas por archivo.");
  for (const c of ["nombre", "plataforma", "categoria", "pais", "fuente", "url"]) if (!(c in rows[0].values)) throw new AppError("missing_column", `Falta la columna "${c}".`);
  const platformOf = byLabel(TREND_PLATFORMS), categoryOf = byLabel(TREND_CATEGORIES), nicheOf = byLabel(CONTENT_CATEGORIES);
  const errors: { line: number; message: string }[] = [];
  const valid: TrendInput[] = [];
  for (const { line, values: v } of rows) {
    const parsed = trendSchema.safeParse({
      name: v.nombre, description: v.descripcion || v.nombre?.padEnd(10, " ·"), platform: platformOf(v.plataforma ?? ""), category: categoryOf(v.categoria ?? ""), country: (v.pais ?? "").toUpperCase(), city: v.ciudad ?? "",
      language: v.idioma || "es", niches: (v.nichos ?? "").split(/[|/]/).flatMap((n) => nicheOf(n) ?? []), sourceName: v.fuente, sourceUrl: v.url, reliability: "observation", audience: v.audiencia ?? "", recommendation: v.recomendacion ?? "",
      metric: METRICS[normalizeName(v.metrica ?? "")] ?? null, value: parseLooseNumber(v.valor),
    });
    if (parsed.success) valid.push(toInput(parsed.data));
    else errors.push({ line, message: `${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}` });
  }
  return { ...(await ingestTrends(valid)), errors };
}

export async function setTrendStatus(id: string, input: { status?: "active" | "obsolete"; reliability?: Reliability }) {
  const [row] = await db().update(trends).set({ ...input, ...(input.status === "active" && { lastVerifiedAt: new Date() }) }).where(eq(trends.id, id)).returning({ id: trends.id });
  if (!row) throw notFound("La tendencia");
}

/* ----------------------------------- Jobs ---------------------------------- */

export async function jobsOverview() {
  const [schedules, runs] = await Promise.all([db().query.jobSchedules.findMany(), db().query.jobRuns.findMany({ orderBy: desc(jobRuns.startedAt), limit: 60 })]);
  return {
    jobs: SCHEDULED_JOBS.map((info) => {
      const schedule = schedules.find((s) => s.job === info.job);
      return { ...info, cron: schedule?.cron ?? info.defaultCron, enabled: schedule?.enabled ?? false, timezone: schedule?.timezone ?? "America/Argentina/Buenos_Aires", lastRun: runs.find((r) => r.job === info.job) ?? null };
    }),
    runs,
  };
}

const assertJob = (job: string) => {
  if (!SCHEDULED_JOBS.some((j) => j.job === job)) throw notFound("El proceso");
};

export async function updateSchedule(job: string, input: { cron: string; enabled: boolean }, by: string) {
  assertJob(job);
  const timezone = (await db().query.jobSchedules.findFirst({ where: eq(jobSchedules.job, job) }))?.timezone ?? "America/Argentina/Buenos_Aires";
  assertCron(input.cron, timezone);
  const [row] = await db().insert(jobSchedules).values({ job, ...input, timezone, updatedBy: by }).onConflictDoUpdate({ target: jobSchedules.job, set: { ...input, updatedBy: by, updatedAt: new Date() } }).returning();
  await applySchedule(row);
}

export async function forceRun(job: string, by: string, sourceId?: string) {
  assertJob(job);
  const id = await enqueue(job, { trigger: "manual", requestedBy: by, sourceId });
  if (!id) throw new AppError("already_running", "Ese proceso ya está en curso o en espera.", 409);
}

/* ---------------------------------- Cuentas --------------------------------- */

export async function listUsers() {
  return db().select({
    id: user.id, name: user.name, email: user.email, role: user.role, plan: user.plan, createdAt: user.createdAt,
    analyses: sql<number>`(select count(*) from analyses a where a.user_id = "user"."id")`.mapWith(Number),
  }).from(user).orderBy(desc(user.createdAt)).limit(200);
}

/** Mientras no haya un proveedor de pagos, los planes se asignan a mano. */
export async function setPlan(userId: string, plan: PlanId) {
  const [row] = await db().update(user).set({ plan }).where(eq(user.id, userId)).returning({ id: user.id });
  if (!row) throw notFound("La cuenta");
}

