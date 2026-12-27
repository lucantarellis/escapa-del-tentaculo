import type { Tone } from "@/components/ui/display";

export const RUN_STATUS: Record<"running" | "succeeded" | "partial" | "failed" | "skipped", { label: string; tone: Tone }> = {
  running: { label: "En curso", tone: "accent" }, succeeded: { label: "Completo", tone: "positive" }, partial: { label: "Parcial", tone: "warning" }, failed: { label: "Falló", tone: "danger" }, skipped: { label: "Omitido", tone: "neutral" },
};
