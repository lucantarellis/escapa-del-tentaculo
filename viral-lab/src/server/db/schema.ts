import { relations, sql } from "drizzle-orm";
import {
  bigint, boolean, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import type {
  AlertKind, AnalysisStage, AnalysisStatus, Audience, Confidence, ContentCategory, Goal, OptimizerTool, Platform, Priority,
  Reliability, ScoreCategory, SegmentVerdict, SignalKind, TrendCategory, TrendPlatform, TrendState,
} from "@/lib/domain";
import type {
  AnalysisResult, CategoryCriterion, ComparisonResult, CreatorLearnings, KnowledgeSnapshot, StageState, TechnicalReport,
  Transcript, TrendEvidence, TrendSaturation, WeeklyReportContent, ChangeProposal, ScoringWeights, ContentProfile,
} from "@/lib/types";
import type { PlanId } from "@/lib/plans";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());

/* ------------------------------ Autenticación ------------------------------ */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").$type<"user" | "admin">().notNull().default("user"),
  plan: text("plan").$type<PlanId>().notNull().default("free"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}).enableRLS();

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("session_user_idx").on(t.userId)]).enableRLS();

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("account_user_idx").on(t.userId)]).enableRLS();

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("verification_identifier_idx").on(t.identifier)]).enableRLS();

/* ----------------------------- Perfil y consumo ---------------------------- */

export const creatorProfiles = pgTable("creator_profiles", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  niche: text("niche").notNull().default(""),
  contentCategories: jsonb("content_categories").$type<ContentCategory[]>().notNull().default([]),
  audience: text("audience").notNull().default(""),
  goals: jsonb("goals").$type<Goal[]>().notNull().default([]),
  visualStyle: text("visual_style").notNull().default(""),
  tone: text("tone").notNull().default(""),
  personality: text("personality").notNull().default(""),
  preferences: text("preferences").notNull().default(""),
  writingRules: text("writing_rules").notNull().default(""),
  platforms: jsonb("platforms").$type<Exclude<Platform, "multi">[]>().notNull().default([]),
  market: text("market").notNull().default("AR"),
  /** Patrones calculados a partir de análisis propios. Nunca los escribe la IA. */
  learnings: jsonb("learnings").$type<CreatorLearnings>(),
  learningsUpdatedAt: timestamp("learnings_updated_at", { withTimezone: true }),
  updatedAt: updatedAt(),
}).enableRLS();

export const usageEvents = pgTable("usage_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"analysis" | "optimization" | "comparison">().notNull(),
  credits: integer("credits").notNull(),
  refId: text("ref_id"),
  refundedAt: timestamp("refunded_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("usage_user_created_idx").on(t.userId, t.createdAt), index("usage_ref_idx").on(t.refId)]).enableRLS();

/* ---------------------------- Videos y análisis ---------------------------- */

export const videos = pgTable("videos", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  originalName: text("original_name").notNull(),
  storageKey: text("storage_key").notNull().unique(),
  mime: text("mime").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  status: text("status").$type<"uploading" | "ready" | "rejected">().notNull().default("uploading"),
  rejectionReason: text("rejection_reason"),
  durationSec: doublePrecision("duration_sec"),
  width: integer("width"),
  height: integer("height"),
  fps: doublePrecision("fps"),
  hasAudio: boolean("has_audio"),
  thumbnailKey: text("thumbnail_key"),
  createdAt: createdAt(),
}, (t) => [index("videos_user_created_idx").on(t.userId, t.createdAt)]).enableRLS();

export const scoringVersions = pgTable("scoring_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  platform: text("platform").$type<Platform>().notNull(),
  version: text("version").notNull(),
  status: text("status").$type<"draft" | "active" | "archived">().notNull().default("draft"),
  weights: jsonb("weights").$type<ScoringWeights>().notNull(),
  changelog: text("changelog").notNull(),
  /** Categorías cuyo peso cambió respecto de la versión anterior. */
  changedCategories: jsonb("changed_categories").$type<ScoreCategory[]>().notNull().default([]),
  signalIds: jsonb("signal_ids").$type<string[]>().notNull().default([]),
  createdBy: text("created_by"),
  activatedAt: timestamp("activated_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("scoring_platform_version_idx").on(t.platform, t.version),
  uniqueIndex("scoring_one_active_idx").on(t.platform).where(sql`status = 'active'`),
]).enableRLS();

export const analyses = pgTable("analyses", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  videoId: uuid("video_id").notNull().references(() => videos.id, { onDelete: "cascade" }),
  platform: text("platform").$type<Platform>().notNull(),
  goal: text("goal").$type<Goal>().notNull(),
  category: text("category").$type<ContentCategory>().notNull(),
  audience: text("audience").$type<Audience>().notNull(),
  intent: text("intent").notNull().default(""),
  market: text("market").notNull().default("AR"),
  status: text("status").$type<AnalysisStatus>().notNull().default("queued"),
  stage: text("stage").$type<AnalysisStage>(),
  stages: jsonb("stages").$type<StageState[]>().notNull().default([]),
  attempts: integer("attempts").notNull().default(0),
  errorCode: text("error_code"),
  errorMessage: text("error_message"),
  scoringVersionId: uuid("scoring_version_id").references(() => scoringVersions.id, { onDelete: "set null" }),
  score: integer("score"),
  scoreLow: integer("score_low"),
  scoreHigh: integer("score_high"),
  confidence: text("confidence").$type<Confidence>(),
  technical: jsonb("technical").$type<TechnicalReport>(),
  transcript: jsonb("transcript").$type<Transcript>(),
  profile: jsonb("profile").$type<ContentProfile>(),
  result: jsonb("result").$type<AnalysisResult>(),
  knowledge: jsonb("knowledge").$type<KnowledgeSnapshot>(),
  aiProvider: text("ai_provider"),
  aiModel: text("ai_model"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  index("analyses_user_created_idx").on(t.userId, t.createdAt),
  index("analyses_video_idx").on(t.videoId),
  index("analyses_status_idx").on(t.status),
]).enableRLS();

export const analysisCategories = pgTable("analysis_categories", {
  analysisId: uuid("analysis_id").notNull().references(() => analyses.id, { onDelete: "cascade" }),
  key: text("key").$type<ScoreCategory>().notNull(),
  applicable: boolean("applicable").notNull(),
  score: integer("score"),
  /** Peso efectivo (0-100) después de adaptar por plataforma, objetivo y categoría. */
  weight: doublePrecision("weight").notNull().default(0),
  confidence: text("confidence").$type<Confidence>().notNull(),
  summary: text("summary").notNull(),
  notApplicableReason: text("not_applicable_reason"),
  criteria: jsonb("criteria").$type<CategoryCriterion[]>().notNull().default([]),
  strengths: jsonb("strengths").$type<string[]>().notNull().default([]),
  weaknesses: jsonb("weaknesses").$type<string[]>().notNull().default([]),
}, (t) => [primaryKey({ columns: [t.analysisId, t.key] })]).enableRLS();

export const analysisSegments = pgTable("analysis_segments", {
  analysisId: uuid("analysis_id").notNull().references(() => analyses.id, { onDelete: "cascade" }),
  idx: integer("idx").notNull(),
  startSec: doublePrecision("start_sec").notNull(),
  endSec: doublePrecision("end_sec").notNull(),
  /** Qué hecho del video definió el final del intervalo. */
  boundary: text("boundary").$type<"cut" | "speech" | "silence" | "time" | "end">().notNull(),
  frameSec: doublePrecision("frame_sec").notNull(),
  frameKey: text("frame_key"),
  speech: text("speech").notNull().default(""),
  verdict: text("verdict").$type<SegmentVerdict>(),
  observation: text("observation").notNull().default(""),
  problem: text("problem"),
  recommendation: text("recommendation"),
  priority: text("priority").$type<Priority>().notNull().default("none"),
  measured: jsonb("measured").$type<{ cuts: number; motion: number; loudness: number | null; silenceRatio: number; brightness: number; wordsPerSec: number }>().notNull(),
}, (t) => [primaryKey({ columns: [t.analysisId, t.idx] })]).enableRLS();

export const optimizations = pgTable("optimizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  analysisId: uuid("analysis_id").notNull().references(() => analyses.id, { onDelete: "cascade" }),
  tool: text("tool").$type<OptimizerTool>().notNull(),
  instructions: text("instructions").notNull().default(""),
  status: text("status").$type<"queued" | "processing" | "completed" | "failed">().notNull().default("queued"),
  output: jsonb("output").$type<unknown>(),
  errorMessage: text("error_message"),
  aiModel: text("ai_model"),
  createdAt: createdAt(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (t) => [index("optimizations_analysis_idx").on(t.analysisId, t.tool, t.createdAt)]).enableRLS();

export const comparisons = pgTable("comparisons", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  analysisAId: uuid("analysis_a_id").notNull().references(() => analyses.id, { onDelete: "cascade" }),
  analysisBId: uuid("analysis_b_id").notNull().references(() => analyses.id, { onDelete: "cascade" }),
  goal: text("goal").$type<Goal>().notNull(),
  status: text("status").$type<"waiting" | "completed" | "failed">().notNull().default("waiting"),
  result: jsonb("result").$type<ComparisonResult>(),
  errorMessage: text("error_message"),
  createdAt: createdAt(),
}, (t) => [index("comparisons_user_idx").on(t.userId, t.createdAt)]).enableRLS();

export const publications = pgTable("publications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  analysisId: uuid("analysis_id").notNull().references(() => analyses.id, { onDelete: "cascade" }),
  platform: text("platform").$type<Exclude<Platform, "multi">>().notNull(),
  url: text("url"),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
  measuredAt: timestamp("measured_at", { withTimezone: true }).notNull().defaultNow(),
  source: text("source").$type<"manual" | "csv">().notNull().default("manual"),
  views: integer("views"),
  likes: integer("likes"),
  comments: integer("comments"),
  shares: integer("shares"),
  saves: integer("saves"),
  avgWatchSec: doublePrecision("avg_watch_sec"),
  completionRate: doublePrecision("completion_rate"),
  /** Retención a los 3 segundos, en porcentaje. */
  retention3s: doublePrecision("retention_3s"),
  newFollowers: integer("new_followers"),
  clicks: integer("clicks"),
  createdAt: createdAt(),
}, (t) => [
  index("publications_user_idx").on(t.userId, t.publishedAt),
  uniqueIndex("publications_analysis_platform_idx").on(t.analysisId, t.platform),
]).enableRLS();

/* ------------------------- Viral Intelligence Engine ------------------------ */

export const sources = pgTable("sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  platform: text("platform").$type<TrendPlatform | "all">().notNull(),
  type: text("type").$type<"newsroom" | "support" | "guidelines" | "creators" | "business" | "transparency" | "report" | "agency" | "api" | "feed" | "other">().notNull(),
  reliability: text("reliability").$type<Reliability>().notNull(),
  /** Cómo se actualiza: RSS, página pública, API oficial, investigación asistida o carga manual. */
  adapter: text("adapter").$type<"rss" | "webpage" | "manual">().notNull(),
  enabled: boolean("enabled").notNull().default(true),
  availability: text("availability").$type<"unknown" | "ok" | "error" | "blocked" | "manual">().notNull().default("unknown"),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastChangedAt: timestamp("last_changed_at", { withTimezone: true }),
  lastError: text("last_error"),
  consecutiveErrors: integer("consecutive_errors").notNull().default(0),
  etag: text("etag"),
  lastModified: text("last_modified"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
}).enableRLS();

export const sourceSnapshots = pgTable("source_snapshots", {
  id: uuid("id").primaryKey().defaultRandom(),
  sourceId: uuid("source_id").notNull().references(() => sources.id, { onDelete: "cascade" }),
  contentHash: text("content_hash").notNull(),
  content: text("content").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("snapshots_source_idx").on(t.sourceId, t.fetchedAt)]).enableRLS();

export const platformSignals = pgTable("platform_signals", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  platform: text("platform").$type<Exclude<Platform, "multi">>().notNull(),
  kind: text("kind").$type<SignalKind>().notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  /** Qué dice la plataforma sobre su peso. Si no lo publica, se aclara. */
  weightNote: text("weight_note").notNull(),
  sourceId: uuid("source_id").references(() => sources.id, { onDelete: "set null" }),
  sourceName: text("source_name").notNull(),
  sourceUrl: text("source_url").notNull(),
  reliability: text("reliability").$type<Reliability>().notNull(),
  /** Chequeo automático que VIRAL LAB corre sobre el video, si existe. */
  checkKey: text("check_key"),
  status: text("status").$type<"active" | "needs_review" | "obsolete">().notNull().default("active"),
  verification: text("verification").$type<"document" | "search_extract" | "admin">().notNull(),
  effectiveFrom: timestamp("effective_from", { withTimezone: true }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull(),
  obsoleteAt: timestamp("obsolete_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("signals_platform_idx").on(t.platform, t.status)]).enableRLS();

export const platformChanges = pgTable("platform_changes", {
  id: uuid("id").primaryKey().defaultRandom(),
  sourceId: uuid("source_id").references(() => sources.id, { onDelete: "set null" }),
  sourceName: text("source_name").notNull(),
  sourceUrl: text("source_url").notNull(),
  platform: text("platform").$type<TrendPlatform | "all">().notNull(),
  /** Evita registrar dos veces el mismo cambio. */
  dedupeKey: text("dedupe_key").notNull().unique(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  excerpt: text("excerpt").notNull().default(""),
  importance: text("importance").$type<"high" | "medium" | "low">().notNull().default("medium"),
  reliability: text("reliability").$type<Reliability>().notNull(),
  status: text("status").$type<"pending" | "approved" | "rejected" | "obsolete">().notNull().default("pending"),
  proposal: jsonb("proposal").$type<ChangeProposal>(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  detectedAt: timestamp("detected_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: text("reviewed_by"),
  reviewNote: text("review_note"),
}, (t) => [index("changes_status_idx").on(t.status, t.detectedAt)]).enableRLS();

export const trends = pgTable("trends", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** origen + plataforma + país + categoría + nombre normalizado */
  dedupeKey: text("dedupe_key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  platform: text("platform").$type<TrendPlatform>().notNull(),
  category: text("category").$type<TrendCategory>().notNull(),
  country: text("country").notNull(),
  city: text("city"),
  language: text("language").notNull().default("es"),
  niches: jsonb("niches").$type<ContentCategory[]>().notNull().default([]),
  origin: text("origin").notNull(),
  sourceName: text("source_name").notNull(),
  sourceUrl: text("source_url").notNull(),
  reliability: text("reliability").$type<Reliability>().notNull(),
  state: text("state").$type<TrendState>(),
  evidence: jsonb("evidence").$type<TrendEvidence>().notNull(),
  saturation: jsonb("saturation").$type<TrendSaturation>().notNull(),
  audience: text("audience"),
  examples: jsonb("examples").$type<{ title: string; url: string }[]>().notNull().default([]),
  recommendation: text("recommendation"),
  status: text("status").$type<"active" | "obsolete">().notNull().default("active"),
  detectedAt: timestamp("detected_at", { withTimezone: true }).notNull().defaultNow(),
  lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("trends_filter_idx").on(t.status, t.country, t.platform, t.category),
  index("trends_verified_idx").on(t.lastVerifiedAt),
]).enableRLS();

export const trendObservations = pgTable("trend_observations", {
  id: uuid("id").primaryKey().defaultRandom(),
  trendId: uuid("trend_id").notNull().references(() => trends.id, { onDelete: "cascade" }),
  metric: text("metric").$type<"views_total" | "searches" | "mentions" | "uses_total" | "rank">().notNull(),
  value: doublePrecision("value").notNull(),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("observations_trend_idx").on(t.trendId, t.metric, t.observedAt)]).enableRLS();

export const jobSchedules = pgTable("job_schedules", {
  job: text("job").primaryKey(),
  cron: text("cron").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  timezone: text("timezone").notNull().default("America/Argentina/Buenos_Aires"),
  updatedBy: text("updated_by"),
  updatedAt: updatedAt(),
}).enableRLS();

export const jobRuns = pgTable("job_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  job: text("job").notNull(),
  trigger: text("trigger").$type<"schedule" | "manual">().notNull(),
  status: text("status").$type<"running" | "succeeded" | "partial" | "failed" | "skipped">().notNull().default("running"),
  attempt: integer("attempt").notNull().default(1),
  summary: text("summary").notNull().default(""),
  details: jsonb("details").$type<{ item: string; ok: boolean; message: string }[]>().notNull().default([]),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
}, (t) => [index("job_runs_idx").on(t.job, t.startedAt)]).enableRLS();

export const weeklyReports = pgTable("weekly_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  market: text("market").notNull(),
  periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
  periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
  content: jsonb("content").$type<WeeklyReportContent>().notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("weekly_market_period_idx").on(t.market, t.periodEnd)]).enableRLS();

/* ------------------------------ Notificaciones ------------------------------ */

export const alertPreferences = pgTable("alert_preferences", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  kinds: jsonb("kinds").$type<AlertKind[]>().notNull(),
  platforms: jsonb("platforms").$type<Exclude<Platform, "multi">[]>().notNull(),
  categories: jsonb("categories").$type<ContentCategory[]>().notNull().default([]),
  updatedAt: updatedAt(),
}).enableRLS();

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  kind: text("kind").$type<AlertKind | "analysis_done" | "analysis_failed" | "comparison_done" | "job_failed">().notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  href: text("href"),
  dedupeKey: text("dedupe_key"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  index("notifications_user_idx").on(t.userId, t.createdAt),
  uniqueIndex("notifications_dedupe_idx").on(t.userId, t.dedupeKey),
]).enableRLS();

/* -------------------------------- Relaciones ------------------------------- */

export const videosRelations = relations(videos, ({ many }) => ({ analyses: many(analyses) }));
export const analysesRelations = relations(analyses, ({ one, many }) => ({
  video: one(videos, { fields: [analyses.videoId], references: [videos.id] }),
  scoringVersion: one(scoringVersions, { fields: [analyses.scoringVersionId], references: [scoringVersions.id] }),
  categories: many(analysisCategories),
  segments: many(analysisSegments),
  publications: many(publications),
  optimizations: many(optimizations),
}));
export const analysisCategoriesRelations = relations(analysisCategories, ({ one }) => ({
  analysis: one(analyses, { fields: [analysisCategories.analysisId], references: [analyses.id] }),
}));
export const analysisSegmentsRelations = relations(analysisSegments, ({ one }) => ({
  analysis: one(analyses, { fields: [analysisSegments.analysisId], references: [analyses.id] }),
}));
export const publicationsRelations = relations(publications, ({ one }) => ({
  analysis: one(analyses, { fields: [publications.analysisId], references: [analyses.id] }),
}));
export const optimizationsRelations = relations(optimizations, ({ one }) => ({
  analysis: one(analyses, { fields: [optimizations.analysisId], references: [analyses.id] }),
}));
export const comparisonsRelations = relations(comparisons, ({ one }) => ({
  analysisA: one(analyses, { fields: [comparisons.analysisAId], references: [analyses.id], relationName: "a" }),
  analysisB: one(analyses, { fields: [comparisons.analysisBId], references: [analyses.id], relationName: "b" }),
}));
export const trendsRelations = relations(trends, ({ many }) => ({ observations: many(trendObservations) }));
export const trendObservationsRelations = relations(trendObservations, ({ one }) => ({
  trend: one(trends, { fields: [trendObservations.trendId], references: [trends.id] }),
}));
