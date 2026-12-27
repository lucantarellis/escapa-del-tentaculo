/** Catálogo de trabajos. Lo comparten la web (encola), el worker (procesa) y el panel de administración. */

export const QUEUES = {
  analysis: "analysis.run",
  optimization: "optimization.run",
  cleanup: "maintenance.cleanup",
  sourcesSync: "intel.sources.sync",
  trendsSync: "intel.trends.sync",
  formatsSync: "intel.formats.sync",
  weeklyReport: "intel.report.weekly",
} as const;

export interface AnalysisJob { analysisId: string }
export interface OptimizationJob { optimizationId: string }
export interface IntelJob { trigger?: "schedule" | "manual"; requestedBy?: string; sourceId?: string }

export interface ScheduledJobInfo {
  job: string;
  label: string;
  description: string;
  defaultCron: string;
}

export const SCHEDULED_JOBS: ScheduledJobInfo[] = [
  { job: QUEUES.sourcesSync, label: "Fuentes oficiales", description: "Lee cada fuente habilitada y registra cambios en su contenido.", defaultCron: "17 6 * * *" },
  { job: QUEUES.trendsSync, label: "Tendencias", description: "Consulta las APIs y feeds de tendencias conectados y recalcula su estado.", defaultCron: "23 */6 * * *" },
  { job: QUEUES.formatsSync, label: "Formatos y recursos creativos", description: "Investigación web asistida por IA, siempre con enlaces a la fuente.", defaultCron: "41 */12 * * *" },
  { job: QUEUES.weeklyReport, label: "Informe semanal", description: "Resume cambios, tendencias y huecos de información de la semana.", defaultCron: "7 7 * * 1" },
  { job: QUEUES.cleanup, label: "Limpieza", description: "Borra subidas abandonadas y capturas antiguas de fuentes.", defaultCron: "11 4 * * *" },
];
