import { PLATFORMS, type SinglePlatform } from "@/lib/domain";
import type { ContentProfile, EligibilityCheck, TechnicalReport } from "@/lib/types";

export interface CheckSignal { id: string; platform: SinglePlatform; checkKey: string | null; title: string }

type Verdict = Pick<EligibilityCheck, "status" | "detail">;
type Checker = (t: TechnicalReport, p: ContentProfile | null, platform: SinglePlatform) => Verdict;

const flag = (key: "watermark" | "qrCode" | "borders" | "mostlyText", yes: string, no: string): Checker => (_t, p) => {
  if (!p) return { status: "unknown", detail: "Se revisa con el análisis de IA, que no está disponible." };
  return p.flags[key] ? { status: "fail", detail: `${yes} ${p.flags.flagsEvidence}`.trim() } : { status: "pass", detail: no };
};

/**
 * Chequeos automáticos. Cada uno solo corre si existe una señal vigente en la base de conocimiento
 * que lo respalde (`checkKey`): si la plataforma cambia la regla y se marca obsoleta, deja de aplicarse.
 */
const CHECKS: Record<string, { label: string; run: Checker }> = {
  vertical: {
    label: "Formato vertical",
    run: (t) => {
      const ratio = t.probe.width / t.probe.height;
      if (Math.abs(ratio - 9 / 16) < 0.03) return { status: "pass", detail: `${t.probe.width}×${t.probe.height}, proporción 9:16.` };
      if (ratio < 1) return { status: "warn", detail: `Es vertical pero no 9:16 (${t.probe.width}×${t.probe.height}).` };
      return { status: "fail", detail: `El video no es vertical (${t.probe.width}×${t.probe.height}).` };
    },
  },
  max_180s: {
    label: "Hasta 3 minutos",
    run: (t) => t.probe.durationSec <= 180
      ? { status: "pass", detail: `Dura ${Math.round(t.probe.durationSec)} segundos.` }
      : { status: "fail", detail: `Dura ${Math.round(t.probe.durationSec)} segundos y el límite documentado es 180.` },
  },
  resolution: {
    label: "Resolución suficiente",
    run: (t) => {
      const side = Math.min(t.probe.width, t.probe.height);
      const detail = `Lado menor de ${side} píxeles.`;
      return side >= 720 ? { status: "pass", detail } : side >= 540 ? { status: "warn", detail } : { status: "fail", detail };
    },
  },
  has_audio: {
    label: "Con sonido",
    run: (t) => t.audio.present && t.audio.integratedLufs !== null
      ? { status: "pass", detail: "El video tiene audio audible." }
      : { status: "fail", detail: "El video no tiene sonido." },
  },
  not_static: {
    label: "Imagen en movimiento",
    run: (t) => {
      const frozen = t.frozen.reduce((s, r) => s + r.end - r.start, 0) / t.probe.durationSec;
      if (frozen > 0.85) return { status: "fail", detail: "Es prácticamente una imagen fija." };
      return frozen > 0.4 ? { status: "warn", detail: `La imagen está quieta ${Math.round(frozen * 100)}% del tiempo.` } : { status: "pass", detail: "La imagen tiene movimiento." };
    },
  },
  no_watermark: { label: "Sin marcas de agua de otras apps", run: flag("watermark", "Se ve una marca de agua.", "No se ven marcas de agua en los fotogramas revisados.") },
  no_qr: { label: "Sin códigos QR", run: flag("qrCode", "Aparece un código QR.", "No se ven códigos QR en los fotogramas revisados.") },
  no_borders: { label: "Sin bordes", run: flag("borders", "La imagen tiene bordes o marcos.", "La imagen ocupa todo el cuadro.") },
  not_mostly_text: { label: "Texto sin tapar la imagen", run: flag("mostlyText", "El texto ocupa la mayor parte de la pantalla.", "El texto deja ver la imagen.") },
};
export const CHECK_KEYS = Object.keys(CHECKS);

export function runEligibility(signals: CheckSignal[], platforms: SinglePlatform[], technical: TechnicalReport, profile: ContentProfile | null): EligibilityCheck[] {
  return platforms.flatMap((platform) =>
    signals.filter((s) => s.platform === platform && s.checkKey && CHECKS[s.checkKey]).map((signal) => {
      const check = CHECKS[signal.checkKey!];
      return { key: signal.checkKey!, label: check.label, platform, signalId: signal.id, ...check.run(technical, profile, platform) };
    }),
  );
}

export const platformName = (p: SinglePlatform) => PLATFORMS[p].label;
