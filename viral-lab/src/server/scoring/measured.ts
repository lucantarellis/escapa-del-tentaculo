import { criteriaOf, type EvaluatedCategory } from "@/lib/domain";
import type { CategoryCriterion, TechnicalReport } from "@/lib/types";

/**
 * Criterios que se resuelven midiendo el archivo. Reemplazan a la opinión de la IA:
 * el volumen y la resolución son números, no impresiones.
 */
export function measuredCriteria(report: TechnicalReport): Partial<Record<EvaluatedCategory, CategoryCriterion[]>> {
  const out: Partial<Record<EvaluatedCategory, CategoryCriterion[]>> = {};
  const add = (category: EvaluatedCategory, key: string, rating: number, evidence: string, timestamps: number[] = []) => {
    (out[category] ??= []).push({ key, label: criteriaOf(category)[key], rating, evidence, timestamps, source: "measured" });
  };

  const { probe, audio } = report;
  const shortSide = Math.min(probe.width, probe.height);
  const resolution = shortSide >= 1080 ? 4 : shortSide >= 720 ? 3 : shortSide >= 540 ? 2 : shortSide >= 360 ? 1 : 0;
  add("visual_quality", "image_quality", resolution, `Resolución de ${probe.width}×${probe.height} a ${Math.round(probe.fps)} cuadros por segundo.`);

  if (audio.present && audio.integratedLufs !== null) {
    const lufs = audio.integratedLufs;
    const clipped = (audio.truePeakDb ?? -99) > 0;
    // Rango cómodo para escuchar en el teléfono. Es un criterio de mezcla, no una regla de las plataformas.
    let rating = lufs >= -18 && lufs <= -11 ? 4 : lufs >= -22 && lufs <= -9 ? 3 : lufs >= -27 && lufs <= -7 ? 2 : lufs >= -33 ? 1 : 0;
    if (clipped) rating = Math.max(0, rating - 1);
    add("audio", "volume", rating, `Volumen integrado de ${lufs} LUFS${clipped ? ", con picos que saturan" : ""}.`);

    const long = audio.silences.filter((s) => s.end - s.start >= 1);
    const silence = audio.silenceRatio < 0.08 ? 4 : audio.silenceRatio < 0.18 ? 3 : audio.silenceRatio < 0.35 ? 2 : audio.silenceRatio < 0.6 ? 1 : 0;
    add(
      "audio", "silences", silence,
      long.length
        ? `${long.length} ${long.length === 1 ? "silencio" : "silencios"} de un segundo o más; en total, ${Math.round(audio.silenceRatio * 100)}% del video.`
        : `Sin silencios largos (${Math.round(audio.silenceRatio * 100)}% del video).`,
      long.map((s) => s.start),
    );
  }
  return out;
}
