import type {
  AnalysisStage, Confidence, ContentCategory, EvaluatedCategory, Goal, Market, Priority, Reliability, ScoreCategory,
  SinglePlatform, TrendPlatform,
} from "./domain";

/* ---------------------------- Medición técnica ---------------------------- */

export interface VideoProbe {
  container: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  audioCodec: string | null;
  bitrateKbps: number | null;
}

export interface TimeRange { start: number; end: number }

export interface TechnicalReport {
  probe: VideoProbe;
  /** Segundos en los que se detectó un corte de plano. */
  cuts: number[];
  avgShotSec: number;
  longestShot: TimeRange;
  cutsPerMinute: number;
  /** Curvas a 2 muestras por segundo. */
  curves: { t: number[]; motion: number[]; brightness: number[]; loudness: (number | null)[] };
  motionAvg: number;
  brightnessAvg: number;
  contrastAvg: number;
  saturationAvg: number;
  blurAvg: number | null;
  frozen: TimeRange[];
  black: TimeRange[];
  audio: {
    present: boolean;
    integratedLufs: number | null;
    loudnessRange: number | null;
    truePeakDb: number | null;
    silences: TimeRange[];
    silenceRatio: number;
  };
}

export interface TranscriptSegment { start: number; end: number; text: string }
export interface Transcript {
  /** `skipped`: hay audio pero no hay proveedor de transcripción configurado. */
  status: "ok" | "no_audio" | "no_speech" | "skipped" | "failed";
  provider: string | null;
  language: string | null;
  text: string;
  segments: TranscriptSegment[];
  note?: string;
}

/* -------------------------- Comprensión del contenido ---------------------- */

export interface ContentProfile {
  topic: string;
  summary: string;
  format: string;
  detectedCategory: ContentCategory;
  niches: ContentCategory[];
  aesthetic: string;
  language: string;
  peopleOnScreen: boolean;
  hasSpeech: boolean;
  hasOnScreenText: boolean;
  hasMusic: "yes" | "no" | "unknown";
  hookType: "talking_head" | "dynamic_visual" | "static_visual" | "text_led" | "question" | "product" | "other";
  hasCta: boolean;
  onScreenText: { time: number; text: string }[];
  /** Señales que afectan la elegibilidad, vistas en los fotogramas. */
  flags: { watermark: boolean; qrCode: boolean; borders: boolean; mostlyText: boolean; flagsEvidence: string };
}

/* ------------------------------- Evaluación ------------------------------- */

export interface CategoryCriterion {
  key: string;
  label: string;
  /** 0-4, o null cuando no aplica o no se pudo observar. */
  rating: number | null;
  evidence: string;
  timestamps: number[];
  source: "ai" | "measured";
}

export interface CategoryResult {
  key: ScoreCategory;
  applicable: boolean;
  score: number | null;
  weight: number;
  confidence: Confidence;
  summary: string;
  notApplicableReason: string | null;
  criteria: CategoryCriterion[];
  strengths: string[];
  weaknesses: string[];
}

export interface PriorityItem {
  title: string;
  detail: string;
  category: EvaluatedCategory;
  priority: Exclude<Priority, "none">;
  effort: "low" | "medium" | "high";
  timestamps: number[];
  /** Señales de plataforma que respaldan la recomendación. */
  signalIds: string[];
}

export interface EligibilityCheck {
  key: string;
  label: string;
  platform: SinglePlatform;
  status: "pass" | "warn" | "fail" | "unknown";
  detail: string;
  signalId: string | null;
}

export interface TrendMatch {
  trendId: string;
  name: string;
  platform: TrendPlatform;
  country: string;
  category: string;
  state: string | null;
  compatibility: "high" | "medium" | "low";
  reasons: string[];
  warnings: string[];
  /** Cómo aplicarla a este video. Solo existe si la evaluó la IA. */
  howToApply: string | null;
  sourceName: string;
  sourceUrl: string;
  reliability: Reliability;
  lastVerifiedAt: string;
  stateExplanation: string;
}

export interface AnalysisResult {
  summary: string;
  level: string;
  hookSynergy: { rating: number | null; explanation: string };
  priorities: PriorityItem[];
  performance: { label: string; drivers: string[]; risks: string[]; statement: string };
  dimensions: {
    technical: number | null;
    creative: number | null;
    platform: { pass: number; warn: number; fail: number; unknown: number };
    trends: "high" | "medium" | "low" | "none" | "no_data";
  };
  eligibility: EligibilityCheck[];
  trendMatches: TrendMatch[];
  /** Avisos sobre lo que no se pudo evaluar. */
  limitations: string[];
}

export interface KnowledgeSnapshot {
  generatedAt: string;
  market: Market | string;
  scoringVersions: { platform: string; version: string; activatedAt: string | null }[];
  signals: {
    id: string; platform: SinglePlatform; kind: string; title: string; description: string; weightNote: string;
    sourceName: string; sourceUrl: string; reliability: Reliability; verifiedAt: string; verification: string;
  }[];
  trendsConsidered: number;
  trendsLastUpdate: string | null;
}

export interface StageState {
  key: AnalysisStage;
  status: "pending" | "running" | "done" | "skipped" | "failed";
  note?: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface ScoringWeights {
  base: Record<EvaluatedCategory, number>;
  /** Multiplicadores: 1 = sin cambio. */
  goals: Partial<Record<Goal, Partial<Record<EvaluatedCategory, number>>>>;
  categories: Partial<Record<ContentCategory, Partial<Record<EvaluatedCategory, number>>>>;
}

/* -------------------------------- Comparador ------------------------------- */

export interface ComparisonResult {
  winner: "a" | "b" | "tie";
  headline: string;
  reasons: string[];
  scoreGap: number;
  withinMargin: boolean;
  rows: { key: string; label: string; a: string; b: string; better: "a" | "b" | "tie" | "na"; note: string }[];
}

/* ----------------------------- Perfil / insights --------------------------- */

export interface CreatorLearnings {
  analyses: number;
  strongest: { key: ScoreCategory; label: string; average: number; count: number }[];
  weakest: { key: ScoreCategory; label: string; average: number; count: number }[];
  patterns: Insight[];
}

export interface Insight {
  id: string;
  text: string;
  /** Con qué datos se calculó. */
  basis: string;
  kind: "score" | "real_results";
  sampleSize: number;
}

/* ------------------------------ Inteligencia ------------------------------- */

export interface TrendEvidence {
  explanation: string;
  observations: number;
  spanHours: number;
  metric: string | null;
  growthPerDayPct: number | null;
  latestValue: number | null;
}

export interface TrendSaturation {
  level: "low" | "medium" | "high" | null;
  explanation: string;
}

export interface ChangeProposal {
  newSignals: {
    platform: SinglePlatform; kind: string; title: string; description: string; weightNote: string;
  }[];
  obsoleteSignalIds: string[];
  adaptation: string;
  /** Lo redactó un modelo: es una hipótesis hasta que alguien la apruebe. */
  generatedBy: string;
}

export interface WeeklyReportContent {
  changes: { title: string; platform: string; status: string; url: string; detectedAt: string }[];
  newTrends: { name: string; platform: string; category: string; country: string; state: string | null }[];
  movers: { name: string; platform: string; growthPerDayPct: number; state: string | null }[];
  staleTrends: number;
  runs: { succeeded: number; failed: number };
  gaps: string[];
}

export interface AIUsage { inputTokens: number; outputTokens: number }
