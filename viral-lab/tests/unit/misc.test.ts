import { describe, expect, it } from "vitest";
import { parseCsv, parseLooseNumber } from "@/lib/csv";
import type { TechnicalReport } from "@/lib/types";
import { pickExtraTimes } from "@/server/analysis/pipeline";
import { anchor } from "@/server/services/optimizations";
import { buildInsights, interactionRate, type InsightRow } from "@/server/services/insights";
import { categoryPerformance, median } from "@/server/services/publications";
import { localStorageDriver, verifyLocalSignature } from "@/server/storage/local";
import { assertSafeKey } from "@/server/storage/types";
import { colorCuts, parseAudioLog, parseRanges } from "@/server/video/measure";
import { buildSegments, speechBetween } from "@/server/video/segments";
import { assertAcceptableUpload, sniffContainer } from "@/server/video/validate";

const report = (duration: number, cuts: number[], silences: { start: number; end: number }[] = []): TechnicalReport => ({
  probe: { container: "mp4", durationSec: duration, width: 1080, height: 1920, fps: 30, videoCodec: "h264", audioCodec: "aac", bitrateKbps: 1 }, cuts, avgShotSec: 1, longestShot: { start: 0, end: 1 }, cutsPerMinute: 1,
  curves: { t: Array.from({ length: duration * 2 }, (_, i) => i / 2), motion: Array(duration * 2).fill(5), brightness: Array(duration * 2).fill(100), loudness: Array(duration * 2).fill(-15) },
  motionAvg: 1, brightnessAvg: 1, contrastAvg: 1, saturationAvg: 1, blurAvg: null, frozen: [], black: [], audio: { present: true, integratedLufs: -14, loudnessRange: 1, truePeakDb: -1, silences, silenceRatio: 0 },
});

describe("intervalos", () => {
  it.each([[8, []], [14, [2, 5, 8, 10]], [60, [3, 3.4, 9, 30]], [175, []]] as [number, number[]][])("cubren %s segundos sin huecos ni solapes", (duration, cuts) => {
    const segments = buildSegments(report(duration, cuts), []);
    expect(segments[0].start).toBe(0);
    expect(segments.at(-1)!.end).toBeCloseTo(duration, 1);
    segments.slice(1).forEach((s, i) => expect(s.start).toBe(segments[i].end));
    for (const s of segments) expect(s.frameSec).toBeGreaterThanOrEqual(s.start);
    expect(segments.map((s) => s.idx)).toEqual(segments.map((_, i) => i));
  });
  it("prefiere cortar donde el video corta", () => {
    expect(buildSegments(report(14, [2, 5, 8, 10]), [])[0]).toMatchObject({ end: 2, boundary: "cut" });
  });
  it("reparte lo hablado por tiempo", () => {
    expect(speechBetween([{ start: 0, end: 4, text: "uno dos tres cuatro" }], 0, 2)).toBe("uno dos");
  });
  it("mira con más detalle el comienzo sin repetir fotogramas ni pasarse del cupo", () => {
    const segments = buildSegments(report(175, []), []);
    const times = pickExtraTimes(segments, 175, segments.length);
    expect(times.slice(0, 2)).toEqual([0, 0.5]);
    expect(times.length + segments.length).toBeLessThanOrEqual(32);
    expect(Math.max(...times)).toBeLessThan(175);
  });
});

describe("mediciones", () => {
  it("interpreta los rangos aunque el último no cierre", () => {
    expect(parseRanges("start: 1\nend: 2\nstart: 8", /start: ([\d.]+)/g, /end: ([\d.]+)/g, 10)).toEqual([{ start: 1, end: 2 }, { start: 8, end: 10 }]);
  });
  it("sin señal de audio no inventa volumen", () => {
    expect(parseAudioLog("", 10).integrated).toBeNull();
  });
});

describe("archivos", () => {
  it("reconoce el contenedor por sus bytes", () => {
    expect(sniffContainer(Buffer.concat([Buffer.alloc(4), Buffer.from("ftypisom")]))).toBe("mp4");
    expect(sniffContainer(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))).toBe("webm");
    expect(sniffContainer(Buffer.from("<html>"))).toBeNull();
  });
  it("acepta solo MP4, MOV y WebM", () => {
    expect(assertAcceptableUpload({ fileName: "A.MOV", mime: "video/quicktime", sizeBytes: 1 })).toEqual({ mime: "video/quicktime", ext: ".mov" });
    for (const [fileName, mime] of [["a.avi", "video/x-msvideo"], ["a.mp4.html", "video/mp4"], ["a", "video/mp4"]]) expect(() => assertAcceptableUpload({ fileName, mime, sizeBytes: 1 })).toThrow();
  });
  it("las claves no pueden salir del directorio", () => {
    for (const key of ["../x", "u/../../x", "/etc/passwd", "u/a b", "u//x", "u"]) expect(() => assertSafeKey(key), key).toThrow();
  });
  it("las URL firmadas no se pueden adulterar, reutilizar para otra operación ni usar vencidas", async () => {
    const key = "u/a/videos/b/source.mp4";
    const params = new URL(await localStorageDriver.signedUrl(key), "http://x").searchParams;
    expect(verifyLocalSignature("get", key, params)).not.toBeNull();
    expect(verifyLocalSignature("put", key, params)).toBeNull();
    expect(verifyLocalSignature("get", key.replace("/b/", "/c/"), params)).toBeNull();
    const late = new URLSearchParams(params);
    late.set("exp", String(Number(params.get("exp")) + 999));
    expect(verifyLocalSignature("get", key, late)).toBeNull();
    const upload = await localStorageDriver.createUploadTarget(key, { contentType: "video/mp4", sizeBytes: 5, expiresInSec: -1 });
    expect(verifyLocalSignature("put", key, new URL(upload.url, "http://x").searchParams)).toBeNull();
  });
});

describe("observaciones", () => {
  const row = (score: number, hookType: InsightRow["hookType"], over: Partial<InsightRow> = {}): InsightRow => ({ score, hookType, createdAt: now, durationSec: 20, cutsPerMinute: 10, hasCta: null, categories: {}, interactionRate: null, ...over });
  const now = new Date("2026-06-01");
  it("no dice nada con pocos casos o diferencias chicas", () => {
    expect(buildInsights([row(90, "dynamic_visual"), row(20, "talking_head")])).toEqual([]);
    expect(buildInsights([...Array(3)].flatMap(() => [row(71, "dynamic_visual"), row(70, "talking_head")]))).toEqual([]);
  });
  it("compara grupos y muestra con qué datos", () => {
    const [insight] = buildInsights([...Array(3)].flatMap(() => [row(80, "dynamic_visual"), row(55, "talking_head")]));
    expect(insight.text).toBe("Tus videos que abren con una imagen en movimiento puntúan más alto que los que abren hablando a cámara.");
    expect(insight.basis).toMatch(/80 contra 55.*6 análisis/);
  });
  it("cuando hay resultados reales, mandan sobre el score", () => {
    const rows = [...Array(3)].flatMap(() => [row(80, "dynamic_visual", { interactionRate: 2 }), row(55, "talking_head", { interactionRate: 8 })]);
    expect(buildInsights(rows)[0]).toMatchObject({ kind: "real_results", text: expect.stringMatching(/abren hablando a cámara lograron más/) });
  });
  it("la tasa de interacción necesita una base mínima", () => {
    expect(interactionRate({ views: 50, likes: 50, comments: null, shares: null, saves: null })).toBeNull();
    expect(interactionRate({ views: 1000, likes: 40, comments: 5, shares: null, saves: 5 })).toBe(5);
  });
  it("asocia categorías con resultados solo con casos de ambos lados", () => {
    const item = (score: number, rate: number) => ({ rate, categories: [{ key: "audio" as const, score }] });
    expect(categoryPerformance([item(80, 9), item(80, 8), item(40, 2)])).toEqual([]);
    expect(categoryPerformance([item(80, 9), item(85, 8), item(40, 2), item(45, 3)])[0]).toMatchObject({ key: "audio", difference: 6 });
    expect(median([3, 1, 2])).toBe(2);
  });
});

describe("CSV", () => {
  it("lee comillas, punto y coma, saltos dentro de celdas y BOM", () => {
    const rows = parseCsv('\uFEFFTítulo;Me gusta\n"Uno; con\nsalto";5\n\nDos;"6 ""más"""\n');
    expect(rows).toEqual([{ line: 2, values: { titulo: "Uno; con\nsalto", me_gusta: "5" } }, { line: 5, values: { titulo: "Dos", me_gusta: '6 "más"' } }]);
  });
  it.each([["12.450", 12450], ["12,450", 12450], ["12,5", 12.5], ["3.2K", 3200], ["1,2M", 1_200_000], ["1.234.567", 1_234_567], ["1.234,5", 1234.5], ["85%", 85], ["", null], ["abc", null], ["-5", null]])("%s → %s", (raw, value) => {
    expect(parseLooseNumber(raw)).toBe(value);
  });
});

describe("optimizador", () => {
  it("rechaza una portada sobre un fotograma inexistente", () => {
    const raw = { bestFrame: "F9", why: "", text: "", composition: "", legibility: "", alternatives: [] };
    expect(() => anchor("cover", raw, { segments: 2, durationSec: 5, platforms: [], frames: [{ ref: "F1", segment: 0, time: 1 }] })).toThrow(/no existe/);
  });
});

describe("cortes por color", () => {
  const at = (diffs: number[]) => diffs.map((diff, i) => ({ t: i / 10, diff }));
  it("detecta un salto de un solo cuadro aunque la luz no cambie", () => expect(colorCuts(at([0.7, 0.6, 36, 0.1]))).toEqual([0.2]));
  it("no confunde movimiento ni destellos con cortes", () => {
    expect(colorCuts(at([9, 14, 16, 15]))).toEqual([]);
    expect(colorCuts(at([0, 30, 30, 0]))).toEqual([]);
  });
});
