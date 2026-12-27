"use client";

import { GitCompareArrows, Library, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Dropzone } from "@/components/analyze/dropzone";
import { SettingsFields, type Settings } from "@/components/analyze/settings-fields";
import { uploadVideo, type LocalVideo, type UploadLimits } from "@/components/analyze/upload";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { Select } from "@/components/ui/form";
import { api, errorMessage } from "@/lib/api";
import { GOALS, PLATFORMS, type Market } from "@/lib/domain";
import { CREDIT_COST } from "@/lib/plans";
import { clock, number, plural, shortDate } from "@/lib/utils";
import type { CompletedAnalysis } from "@/server/services/library";

type Side = { local: LocalVideo } | { analysis: CompletedAnalysis } | null;
type Key = "a" | "b";

export function CompareForm({ limits, existing, defaults, remaining }: { limits: UploadLimits; existing: CompletedAnalysis[]; defaults: Settings; remaining: number }) {
  const [sides, setSides] = useState<Record<Key, Side>>({ a: null, b: null });
  const [settings, setSettings] = useState(defaults);
  const [progress, setProgress] = useState<Record<Key, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string>();
  // Si algo falla a mitad de camino, el reintento no repite lo que ya se subió ni lo que ya se mandó a analizar.
  const finished = useRef<Record<Key, { video?: string; analysis?: string }>>({ a: {}, b: {} });
  const abort = useRef<AbortController | null>(null);
  const router = useRouter();
  useEffect(() => () => abort.current?.abort(), []);

  const picked = [sides.a, sides.b].flatMap((s) => (s && "analysis" in s ? [s.analysis] : []));
  const uploads = [sides.a, sides.b].filter((s) => s && "local" in s).length;
  const both = Boolean(sides.a && sides.b);
  const base = picked[0];
  const cost = CREDIT_COST.comparison + uploads * CREDIT_COST.analysis;

  const set = (key: Key, side: Side) => {
    const old = sides[key];
    if (old && "local" in old) URL.revokeObjectURL(old.local.url);
    finished.current[key] = {};
    setError(null);
    setSides({ ...sides, [key]: side });
    // La versión ya analizada fija los parámetros: sin eso los pesos serían distintos y no habría comparación justa.
    if (side && "analysis" in side) {
      const { platform, goal, category, audience, intent, market } = side.analysis;
      setSettings({ platform, goal, category, audience, intent, market: market as Market });
    }
  };

  const run = async () => {
    if (uploads && !settings.category) return setCategoryError("Elegí la categoría.");
    setError(null);
    setProgress({ a: 0, b: 0 });
    abort.current = new AbortController();
    const signal = abort.current.signal;
    const resolve = async (key: Key): Promise<string> => {
      const side = sides[key]!;
      if ("analysis" in side) return side.analysis.id;
      const state = finished.current[key];
      state.video ??= await uploadVideo(side.local.file, `${side.local.file.name.replace(/\.[^.]+$/, "").slice(0, 120)} (versión ${key.toUpperCase()})`, (r) => setProgress((p) => p && { ...p, [key]: r }), signal);
      state.analysis ??= (await api<{ id: string }>(`/videos/${state.video}/analyses`, { body: settings })).id;
      return state.analysis;
    };
    try {
      const analysisAId = await resolve("a");
      const analysisBId = await resolve("b");
      const { id } = await api<{ id: string }>("/comparisons", { body: { analysisAId, analysisBId } });
      router.push(`/compare/${id}`);
      router.refresh();
    } catch (e) {
      setProgress(null);
      if (!signal.aborted) setError(errorMessage(e));
    }
  };

  const ratio = progress && uploads ? ((sides.a && "local" in sides.a ? progress.a : 0) + (sides.b && "local" in sides.b ? progress.b : 0)) / uploads : null;
  return (
    <div>
      <div className="grid gap-6 sm:grid-cols-2">
        {(["a", "b"] as const).map((key) => {
          const other = sides[key === "a" ? "b" : "a"];
          const lock = other && "analysis" in other ? other.analysis : null;
          const options = existing.filter((x) => !lock || (x.id !== lock.id && x.platform === lock.platform && x.goal === lock.goal));
          return (
            <section key={key} aria-label={`Versión ${key.toUpperCase()}`}>
              <div className="mb-2.5 flex h-8 items-center justify-between"><h2 className="font-display text-lg font-semibold">Versión {key.toUpperCase()}</h2>{sides[key] && !progress && <Button variant="ghost" size="sm" onClick={() => set(key, null)}><X />Cambiar</Button>}</div>
              <SideView side={sides[key]} />
              {!sides[key] && (
                <>
                  <Dropzone compact limits={limits} label="Subí esta versión" onPick={(local) => set(key, { local })} />
                  {options.length > 0 && (
                    <div className="mt-3 flex items-center gap-2 text-[13px] text-faint"><Library className="size-4 shrink-0" aria-hidden />
                      <Select size="sm" aria-label={`Elegir la versión ${key.toUpperCase()} de la biblioteca`} placeholder="O elegí una ya analizada" value="" onChange={(id) => { const analysis = options.find((x) => x.id === id); if (analysis) set(key, { analysis }); }}
                        options={options.map((x) => ({ value: x.id, label: `${x.title} · ${x.score}`, hint: `${PLATFORMS[x.platform].label} · ${GOALS[x.goal]} · ${shortDate(x.createdAt)}` }))} />
                    </div>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>

      {both && (
        <div className="mt-10 max-w-2xl animate-rise">
          {uploads > 0 && (
            <fieldset disabled={Boolean(progress)} className="min-w-0">
              <h2 className="mb-5 text-[19px] font-semibold">Con qué vara se miden</h2>
              {base && <Notice className="mb-5">La plataforma y el objetivo vienen de la versión que ya analizaste, para que la comparación sea justa.</Notice>}
              <SettingsFields value={settings} onChange={setSettings} locked={Boolean(base)} errors={{ category: settings.category ? undefined : categoryError }} />
            </fieldset>
          )}
          <div className="mt-8 grid gap-4 border-t pt-6">
            {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
            {progress ? (
              <div role="status"><p className="text-sm font-medium">{ratio !== null && ratio < 1 ? `Subiendo… ${Math.round(ratio * 100)}%` : "Preparando la comparación…"}</p>{ratio !== null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full bg-accent transition-[width]" style={{ width: `${ratio * 100}%` }} /></div>}</div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3"><Button size="lg" onClick={run}><GitCompareArrows />Comparar versiones</Button><p className="text-[13px] text-faint">Usa {plural(cost, "crédito", "créditos")}. Te quedan {number(remaining)}.</p></div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SideView({ side }: { side: Side }) {
  if (!side) return null;
  if ("local" in side) {
    return (
      <div><video src={side.local.url} controls playsInline preload="metadata" aria-label={side.local.file.name} className="h-72 w-full rounded-[18px] bg-[#0c0c12] object-contain" />
        <p className="mt-2 truncate text-[13px] text-faint">{side.local.file.name}{side.local.durationSec ? ` · ${clock(side.local.durationSec)}` : ""}</p></div>
    );
  }
  return (
    <div className="card flex h-72 flex-col justify-end p-6">
      <span className="font-display text-5xl font-semibold tracking-tight tabular-nums">{side.analysis.score}</span>
      <p className="mt-3 font-medium">{side.analysis.title}</p>
      <p className="text-[13px] text-faint">{PLATFORMS[side.analysis.platform].label} · {GOALS[side.analysis.goal]} · {shortDate(side.analysis.createdAt)}</p>
    </div>
  );
}
