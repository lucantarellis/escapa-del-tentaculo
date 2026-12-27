"use client";

import { ArrowDown, Check, Copy, Scissors, Star, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Timestamp, usePlayer } from "@/components/results/player";
import { Badge } from "@/components/ui/display";
import { PLATFORMS, type OptimizerTool } from "@/lib/domain";
import { HOOK_TYPES, type HookType, type OptimizerOutput } from "@/lib/optimizer";
import { clock, cn, number } from "@/lib/utils";
import type { AnalysisDetail } from "@/server/services/analyses";

type Segment = AnalysisDetail["segments"][number];
type Props<T extends OptimizerTool> = { output: OptimizerOutput[T]; segments: Segment[] };

export function CopyButton({ text, label = "Copiar", className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={cn("no-print inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[13px] text-muted hover:bg-sunken hover:text-ink dark:hover:bg-line", className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {
          toast.error("El navegador no dejó copiar. Seleccioná el texto a mano.");
        }
      }}>
      {done ? <Check className="size-3.5 text-positive-ink" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}<span aria-live="polite">{done ? "Copiado" : label}</span>
    </button>
  );
}

const Label = ({ children }: { children: ReactNode }) => <h4 className="mb-2 text-sm font-medium">{children}</h4>;

function Hooks({ output }: Props<"hooks">) {
  const groups = (Object.keys(HOOK_TYPES) as HookType[]).map((type) => ({ type, items: output.hooks.filter((h) => h.type === type) })).filter((g) => g.items.length);
  return (
    <div className="space-y-8">
      {groups.map((g) => (
        <section key={g.type}>
          <Label>{HOOK_TYPES[g.type]}</Label>
          <ul className="divide-y border-y">
            {g.items.map((h) => (
              <li key={h.hook} className="py-4">
                <div className="flex items-start justify-between gap-3"><p className="font-display text-lg leading-snug font-medium tracking-tight">{h.hook}</p><CopyButton text={h.hook} /></div>
                <p className="mt-2 max-w-prose text-sm text-muted"><span className="text-ink">Cómo hacerlo. </span>{h.execution}</p>
                <p className="mt-1 max-w-prose text-sm text-muted"><span className="text-ink">Por qué. </span>{h.why}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Script({ output }: Props<"script">) {
  const plain = output.script.map((s) => [s.moment, s.line && `Voz: ${s.line}`, `Imagen: ${s.onScreen}`, s.text && `Texto: ${s.text}`].filter(Boolean).join("\n")).join("\n\n");
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3 text-sm text-muted"><span>Duración estimada: {number(output.estimatedSeconds)} s</span><CopyButton text={plain} label="Copiar guion" /></div>
      <ol className="divide-y border-y">
        {output.script.map((s, i) => (
          <li key={i} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[80px_minmax(0,1fr)]">
            <span className="timecode pt-1 text-faint">{s.moment}</span>
            <div>
              {s.line && <p className="text-[17px] leading-relaxed">{s.line}</p>}
              <p className="mt-1 text-sm text-muted">{s.onScreen}</p>
              {s.text && <p className="mt-2 inline-block rounded-md bg-ink px-2 py-1 text-sm font-medium text-page">{s.text}</p>}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-6 grid gap-6 sm:grid-cols-2"><Bullets title="Qué se conservó" items={output.kept} /><Bullets title="Qué cambió" items={output.changed} /></div>
    </div>
  );
}

const Bullets = ({ title, items }: { title: string; items: string[] }) => items.length ? <div><Label>{title}</Label><ul className="list-disc space-y-1.5 pl-4 text-sm text-muted marker:text-line-strong">{items.map((i) => <li key={i}>{i}</li>)}</ul></div> : null;

function SegmentThumb({ segment, className }: { segment: Segment; className?: string }) {
  const { play } = usePlayer();
  return (
    <button type="button" onClick={() => play(segment.startSec, segment.endSec)} aria-label={`Ver el tramo de ${clock(segment.startSec)} a ${clock(segment.endSec)}`} className={cn("relative h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-line", className)}>
      {segment.frameUrl && <img src={segment.frameUrl} alt="" className="size-full object-cover" />}
      <span className="timecode absolute inset-x-0 bottom-0 bg-[#0c0c12]/65 py-0.5 text-center text-[11px] text-white">{clock(segment.startSec)}</span>
    </button>
  );
}

function Structure({ output, segments }: Props<"structure">) {
  const at = (i: number) => segments.find((s) => s.idx === i);
  const shorten = new Map(output.shorten.map((s) => [s.segment, s]));
  const highlight = new Map(output.highlight.map((s) => [s.segment, s]));
  const total = segments.reduce((sum, s) => sum + s.endSec - s.startSec, 0);
  return (
    <div className="space-y-8">
      <p className="text-sm text-muted">Pasaría de {number(total)} a unos {number(output.estimatedSeconds)} segundos.</p>
      <section>
        <Label>Nuevo orden</Label>
        <ol className="space-y-1">
          {output.order.map((o, i) => {
            const s = at(o.segment);
            if (!s) return null;
            const cut = shorten.get(o.segment), star = highlight.get(o.segment);
            return (
              <li key={`${o.segment}-${i}`}>
                <div className="flex gap-4 rounded-xl border bg-surface p-3">
                  <SegmentThumb segment={s} />
                  <div className="min-w-0 self-center text-sm">
                    <p className="font-medium">{o.role}{o.segment !== i && <span className="font-normal text-faint"> · antes era el tramo {o.segment + 1}</span>}</p>
                    <p className="mt-0.5 text-muted">{o.note}</p>
                    {cut && <p className="mt-1.5 flex items-start gap-1.5 text-warning-ink"><Scissors className="mt-0.5 size-3.5 shrink-0" aria-hidden />Acortar de {number(s.endSec - s.startSec, 1)} a {number(cut.toSeconds, 1)} s. {cut.reason}</p>}
                    {star && <p className="mt-1.5 flex items-start gap-1.5 text-accent-ink"><Star className="mt-0.5 size-3.5 shrink-0" aria-hidden />{star.how}</p>}
                  </div>
                </div>
                {i < output.order.length - 1 && <ArrowDown className="mx-auto my-1 size-3.5 text-faint" aria-hidden />}
              </li>
            );
          })}
        </ol>
      </section>
      {output.remove.length > 0 && (
        <section>
          <Label>Para sacar</Label>
          <ul className="space-y-2">{output.remove.map((r) => { const s = at(r.segment); return s ? <li key={r.segment} className="flex gap-4 rounded-xl bg-danger-soft p-3"><SegmentThumb segment={s} className="opacity-60 grayscale" /><p className="flex items-start gap-2 self-center text-sm"><Trash2 className="mt-0.5 size-3.5 shrink-0 text-danger-ink" aria-hidden />{r.reason}</p></li> : null; })}</ul>
        </section>
      )}
      <section>
        <Label>Otra estructura posible: {output.alternative.name}</Label>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted marker:text-faint">{output.alternative.beats.map((b) => <li key={b}>{b}</li>)}</ol>
        <p className="mt-3 text-sm"><span className="text-faint">Conviene cuando: </span>{output.alternative.when}</p>
      </section>
    </div>
  );
}

function Subtitles({ output }: Props<"subtitles">) {
  const rows: [string, string][] = [["Tamaño", output.size], ["Posición", output.position], ["Jerarquía", output.hierarchy], ["Animación", output.animation]];
  return (
    <div className="space-y-8">
      <div className="grid gap-8 sm:grid-cols-2">
        <section><Label>Tipografías</Label><ul className="space-y-2 text-sm">{output.fonts.map((f) => <li key={f.name}><span className="font-medium">{f.name}</span> <span className="text-muted">{f.use}</span></li>)}</ul></section>
        <section><Label>Colores</Label><ul className="space-y-2 text-sm">{output.colors.map((c) => <li key={c.hex} className="flex items-center gap-3"><span className="size-7 shrink-0 rounded-md border" style={{ background: c.hex }} aria-hidden /><span><code className="text-[13px]">{c.hex}</code> <span className="text-muted">{c.use}</span></span></li>)}</ul></section>
      </div>
      <dl className="divide-y border-y text-sm">{rows.map(([k, v]) => <div key={k} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[110px_minmax(0,1fr)]"><dt className="font-medium">{k}</dt><dd className="text-muted">{v}</dd></div>)}</dl>
      {output.fixes.length > 0 && <section><Label>Correcciones sobre tus textos</Label><ul className="space-y-3 text-sm">{output.fixes.map((f, i) => <li key={i}>{f.time !== null && <Timestamp t={f.time} />} <s className="text-faint">{f.current}</s> <span className="font-medium">{f.suggestion}</span></li>)}</ul></section>}
      {output.example.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-medium">Cómo partir las líneas</h4><CopyButton text={output.example.join("\n")} /></div>
          <div className="grid gap-2 rounded-xl bg-[#0c0c12] p-6 text-center font-display text-lg font-semibold text-white">{output.example.map((l, i) => <p key={i}>{l}</p>)}</div>
        </section>
      )}
    </div>
  );
}

const CTA_STYLE = { spoken: "Dicho", on_screen: "En pantalla", caption: "En la descripción", visual: "Visual" } as const;
function Ctas({ output }: Props<"cta">) {
  return (
    <ul className="divide-y border-y">
      {output.ctas.map((c) => (
        <li key={c.text} className="py-4">
          <div className="flex items-start justify-between gap-3"><p className="font-display text-lg leading-snug font-medium tracking-tight">{c.text}</p><CopyButton text={c.text} /></div>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted"><Badge tone="accent">{CTA_STYLE[c.style]}</Badge>{c.placement}</p>
          <p className="mt-1.5 max-w-prose text-sm text-muted">{c.why}</p>
        </li>
      ))}
    </ul>
  );
}

function Captions({ output }: Props<"captions">) {
  return (
    <div className="space-y-5">
      {output.captions.map((c) => (
        <article key={c.platform} className="rounded-xl border bg-surface p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3"><h4 className="text-sm font-medium">{PLATFORMS[c.platform].label}</h4><CopyButton text={c.caption} /></div>
          <p className="text-[15px] leading-relaxed whitespace-pre-line">{c.caption}</p>
          <p className="mt-4 border-t pt-3 text-[13px] text-muted"><span className="text-ink">Antes de tocar “más” se lee: </span>{c.firstLine}</p>
          <p className="mt-1 text-[13px] text-muted">{c.why}</p>
        </article>
      ))}
    </div>
  );
}

const TAG_ROLE = { topic: "Tema", niche: "Nicho", format: "Formato", location: "Lugar" } as const;
function Seo({ output }: Props<"seo">) {
  return (
    <div className="space-y-8">
      <section>
        <Label>Palabras clave</Label>
        <ul className="divide-y border-y text-sm">{output.keywords.map((k) => <li key={k.term} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[200px_minmax(0,1fr)]"><span className="font-medium">{k.term}</span><span className="text-muted">{k.intent} <span className="text-faint">Dónde: {k.where}</span></span></li>)}</ul>
      </section>
      <section>
        <div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-medium">Hashtags</h4><CopyButton text={output.hashtags.map((h) => h.tag).join(" ")} label="Copiar todos" /></div>
        <ul className="divide-y border-y text-sm">{output.hashtags.map((h) => <li key={h.tag} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[200px_minmax(0,1fr)]"><span className="font-medium">{h.tag} <Badge className="ml-1">{TAG_ROLE[h.role]}</Badge></span><span className="text-muted">{h.why}</span></li>)}</ul>
      </section>
      <p className="max-w-prose text-[13px] text-faint">{output.note} Ordenan y dan contexto al video. No garantizan alcance.</p>
    </div>
  );
}

function Cover({ output, segments }: Props<"cover">) {
  const { play } = usePlayer();
  const frame = (i: number) => segments.find((s) => s.idx === i)?.frameUrl;
  return (
    <div className="space-y-8">
      <div className="grid items-start gap-6 sm:grid-cols-[200px_minmax(0,1fr)]">
        <figure><div className="aspect-[9/16] overflow-hidden rounded-xl bg-line">{frame(output.best.segment) && <img src={frame(output.best.segment)!} alt="Fotograma recomendado para la portada" className="size-full object-cover" />}</div><figcaption className="mt-2"><Timestamp t={output.best.time} /></figcaption></figure>
        <div className="space-y-4 text-sm">
          <p className="max-w-prose text-[15px]">{output.why}</p>
          <div><Label>Texto para la portada</Label><div className="flex items-start justify-between gap-3 border-y py-3"><p className="font-display text-xl font-semibold tracking-tight">{output.text}</p><CopyButton text={output.text} /></div></div>
          <p className="max-w-prose text-muted"><span className="font-medium text-ink">Composición. </span>{output.composition}</p>
          <p className="max-w-prose text-muted"><span className="font-medium text-ink">Legibilidad. </span>{output.legibility}</p>
        </div>
      </div>
      {output.alternatives.length > 0 && (
        <section>
          <Label>Alternativas</Label>
          <ul className="grid gap-5 sm:grid-cols-3">{output.alternatives.map((a) => <li key={`${a.segment}-${a.time}`} className="flex gap-3 text-sm sm:block"><button type="button" onClick={() => play(a.time)} aria-label={`Ver el segundo ${clock(a.time)}`} className="aspect-[9/16] w-20 shrink-0 overflow-hidden rounded-lg bg-line sm:w-full">{frame(a.segment) && <img src={frame(a.segment)!} alt="" className="size-full object-cover" />}</button><p className="text-muted sm:mt-2"><span className="timecode text-ink">{clock(a.time)}</span> {a.idea}</p></li>)}</ul>
        </section>
      )}
    </div>
  );
}

const VIEWS: { [K in OptimizerTool]: (props: Props<K>) => ReactNode } = { hooks: Hooks, script: Script, structure: Structure, subtitles: Subtitles, cta: Ctas, captions: Captions, seo: Seo, cover: Cover };
export function ToolOutput({ tool, output, segments }: { tool: OptimizerTool; output: unknown; segments: Segment[] }) {
  // `tool` y `output` se guardan juntos y se validan al generarse.
  const View = VIEWS[tool] as (props: { output: unknown; segments: Segment[] }) => ReactNode;
  return <View output={output} segments={segments} />;
}
