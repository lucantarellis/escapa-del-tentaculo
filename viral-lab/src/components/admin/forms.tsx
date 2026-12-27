"use client";

import { FileUp, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CsvImport } from "@/components/ui/csv-import";
import { Chips, Field, Input, Select, Textarea, optionsOf } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { CONTENT_CATEGORIES, GLOBAL_MARKET, MARKETS, PLATFORMS, RELIABILITY, SIGNAL_KINDS, SINGLE_PLATFORMS, TREND_CATEGORIES, TREND_PLATFORMS, type ContentCategory, type Reliability, type SignalKind, type SinglePlatform, type TrendCategory, type TrendPlatform } from "@/lib/domain";
import { ApiForm } from "./action";

const PLATFORM_OPTIONS = [{ value: "all", label: "Todas" }, ...optionsOf(TREND_PLATFORMS)];
export const SOURCE_TYPES = { newsroom: "Newsroom", support: "Centro de ayuda", guidelines: "Normas", creators: "Para creadores", business: "Para empresas", transparency: "Transparencia", report: "Informe", agency: "Agencia", api: "API", feed: "Feed", other: "Otra" };
export const ADAPTERS = { rss: "Feed RSS o Atom", webpage: "Página pública", manual: "Carga manual" };
const SOURCE_RELIABILITY = (["official", "secondary", "observation"] as const).map((v) => ({ value: v, label: RELIABILITY[v].label, hint: RELIABILITY[v].description }));

export interface SourceValues { id: string; name: string; url: string; platform: string; type: string; reliability: Reliability; adapter: string; notes: string }
export function SourceDialog({ source }: { source?: SourceValues }) {
  return (
    <Dialog wide title={source ? "Editar fuente" : "Agregar fuente"} trigger={source ? <Button variant="ghost" size="icon" aria-label={`Editar ${source.name}`}><Pencil /></Button> : <Button><Plus />Agregar fuente</Button>}>
      {(close) => <SourceForm source={source} onDone={close} />}
    </Dialog>
  );
}
function SourceForm({ source, onDone }: { source?: SourceValues; onDone: () => void }) {
  const [v, setV] = useState({ platform: source?.platform ?? "all", type: source?.type ?? "newsroom", reliability: (source?.reliability ?? "official") as string, adapter: source?.adapter ?? "webpage" });
  return (
    <ApiForm path={source ? `/admin/sources/${source.id}` : "/admin/sources"} method={source ? "PATCH" : "POST"} success="Fuente guardada." onDone={onDone} read={(d) => ({ ...v, name: d.get("name"), url: d.get("url"), notes: d.get("notes") })}>
      {(err) => (
        <>
          <Field label="Nombre" error={err("name")}>{(p) => <Input {...p} name="name" defaultValue={source?.name} required maxLength={140} />}</Field>
          <Field label="Enlace" error={err("url")} hint="Solo páginas públicas que permitan lectura automática. Si no la permiten, elegí carga manual.">{(p) => <Input {...p} name="url" type="url" defaultValue={source?.url} required />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Plataforma">{(p) => <Select {...p} value={v.platform} onChange={(x) => setV({ ...v, platform: x })} options={PLATFORM_OPTIONS} />}</Field>
            <Field label="Tipo">{(p) => <Select {...p} value={v.type} onChange={(x) => setV({ ...v, type: x })} options={optionsOf(SOURCE_TYPES)} />}</Field>
            <Field label="Confiabilidad">{(p) => <Select {...p} value={v.reliability} onChange={(x) => setV({ ...v, reliability: x })} options={SOURCE_RELIABILITY} />}</Field>
            <Field label="Cómo se actualiza">{(p) => <Select {...p} value={v.adapter} onChange={(x) => setV({ ...v, adapter: x })} options={optionsOf(ADAPTERS)} />}</Field>
          </div>
          <Field label="Notas" optional>{(p) => <Textarea {...p} name="notes" className="min-h-16" defaultValue={source?.notes} maxLength={500} />}</Field>
        </>
      )}
    </ApiForm>
  );
}

export function ManualChangeDialog({ sourceId, sourceName, url }: { sourceId: string; sourceName: string; url: string }) {
  return (
    <Dialog title="Registrar una novedad" description={sourceName} trigger={<Button variant="secondary" size="sm">Registrar novedad</Button>}>
      {(close) => (
        <ApiForm path={`/admin/sources/${sourceId}/changes`} success="Quedó en revisión." submit="Registrar" onDone={close} read={(d) => ({ title: d.get("title"), summary: d.get("summary"), url: d.get("url"), publishedAt: d.get("publishedAt") ? `${d.get("publishedAt")}T12:00:00-03:00` : null })}>
          {(err) => (
            <>
              <Field label="Qué cambió" error={err("title")}>{(p) => <Input {...p} name="title" required maxLength={300} />}</Field>
              <Field label="Resumen" error={err("summary")} hint="Con tus palabras y fiel al documento.">{(p) => <Textarea {...p} name="summary" required maxLength={4000} />}</Field>
              <Field label="Enlace al documento" error={err("url")}>{(p) => <Input {...p} name="url" type="url" defaultValue={url} required />}</Field>
              <Field label="Fecha de publicación" optional>{(p) => <Input {...p} name="publishedAt" type="date" />}</Field>
            </>
          )}
        </ApiForm>
      )}
    </Dialog>
  );
}

export function SignalDialog({ sources, platform: initial }: { sources: { id: string; name: string }[]; platform: SinglePlatform }) {
  const [platform, setPlatform] = useState<SinglePlatform | "">(initial);
  const [kind, setKind] = useState<SignalKind | "">("recommendation");
  const [sourceId, setSourceId] = useState("");
  return (
    <Dialog wide title="Agregar señal" description="Algo que la plataforma dijo en un documento que ya leíste." trigger={<Button><Plus />Agregar señal</Button>}>
      {(close) => (
        <ApiForm path="/admin/signals" success="Señal agregada." onDone={close} read={(d) => ({ platform, kind, sourceId, title: d.get("title"), description: d.get("description"), weightNote: d.get("weightNote"), effectiveFrom: d.get("effectiveFrom") || null })}>
          {(err) => (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Plataforma">{(p) => <Select {...p} value={platform} onChange={setPlatform} options={SINGLE_PLATFORMS.map((x) => ({ value: x, label: PLATFORMS[x].label }))} />}</Field>
                <Field label="Tipo">{(p) => <Select {...p} value={kind} onChange={setKind} options={optionsOf(SIGNAL_KINDS)} />}</Field>
              </div>
              <Field label="Título" error={err("title")}>{(p) => <Input {...p} name="title" required maxLength={160} />}</Field>
              <Field label="Qué dice la plataforma" error={err("description")}>{(p) => <Textarea {...p} name="description" required maxLength={1200} />}</Field>
              <Field label="Qué dice sobre su peso" optional hint="Si no lo publica, dejalo vacío y se aclara solo.">{(p) => <Input {...p} name="weightNote" maxLength={300} />}</Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Fuente" error={err("sourceId")}>{(p) => <Select {...p} value={sourceId} onChange={setSourceId} options={sources.map((s) => ({ value: s.id, label: s.name }))} />}</Field>
                <Field label="Vigente desde" optional>{(p) => <Input {...p} name="effectiveFrom" type="date" />}</Field>
              </div>
            </>
          )}
        </ApiForm>
      )}
    </Dialog>
  );
}

const METRICS = { views_total: "Visualizaciones acumuladas", searches: "Búsquedas estimadas", mentions: "Videos que la usan", uses_total: "Usos acumulados", rank: "Posición en un ranking" };
const COUNTRIES = [...optionsOf(MARKETS), { value: GLOBAL_MARKET, label: "Global" }];
export function TrendDialog() {
  return (
    <Dialog wide title="Cargar una tendencia" description="Con su fuente. Si ya existe, se suma una medición nueva y se recalcula su estado." trigger={<Button><Plus />Cargar tendencia</Button>}>{(close) => <TrendForm onDone={close} />}</Dialog>
  );
}
function TrendForm({ onDone }: { onDone: () => void }) {
  const [v, setV] = useState<{ platform: TrendPlatform | ""; category: TrendCategory | ""; country: string; reliability: Reliability | ""; niches: ContentCategory[]; metric: string }>({ platform: "tiktok", category: "", country: "AR", reliability: "observation", niches: [], metric: "" });
  return (
    <ApiForm path="/admin/trends" success="Tendencia guardada." onDone={onDone} read={(d) => ({
      ...v, metric: v.metric || null, value: d.get("value") ? Number(d.get("value")) : null, language: MARKETS[v.country as keyof typeof MARKETS]?.language ?? "es",
      ...Object.fromEntries(["name", "description", "city", "sourceName", "sourceUrl", "audience", "recommendation"].map((k) => [k, d.get(k) ?? ""])),
    })}>
      {(err) => (
        <>
          <Field label="Nombre" error={err("name")}>{(p) => <Input {...p} name="name" required maxLength={160} />}</Field>
          <Field label="Descripción" error={err("description")}>{(p) => <Textarea {...p} name="description" className="min-h-16" required maxLength={1000} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Plataforma">{(p) => <Select {...p} value={v.platform} onChange={(x) => setV({ ...v, platform: x })} options={optionsOf(TREND_PLATFORMS)} />}</Field>
            <Field label="Categoría" error={err("category")}>{(p) => <Select {...p} value={v.category} onChange={(x) => setV({ ...v, category: x })} options={optionsOf(TREND_CATEGORIES)} />}</Field>
            <Field label="Mercado">{(p) => <Select {...p} value={v.country} onChange={(x) => setV({ ...v, country: x })} options={COUNTRIES} />}</Field>
            <Field label="Ciudad" optional>{(p) => <Input {...p} name="city" maxLength={80} />}</Field>
            <Field label="Fuente" error={err("sourceName")}>{(p) => <Input {...p} name="sourceName" required maxLength={160} />}</Field>
            <Field label="Enlace a la fuente" error={err("sourceUrl")}>{(p) => <Input {...p} name="sourceUrl" type="url" required />}</Field>
            <Field label="Confiabilidad">{(p) => <Select {...p} value={v.reliability} onChange={(x) => setV({ ...v, reliability: x })} options={optionsOf(RELIABILITY)} />}</Field>
            <Field label="Audiencia potencial" optional>{(p) => <Input {...p} name="audience" maxLength={300} />}</Field>
            <Field label="Qué se midió" optional hint="Tres mediciones en más de 48 horas permiten clasificarla.">{(p) => <Select {...p} value={v.metric} any="Sin medición" onChange={(x) => setV({ ...v, metric: x })} options={optionsOf(METRICS)} />}</Field>
            <Field label="Valor de hoy" optional error={err("value")}>{(p) => <Input {...p} name="value" type="number" min={0} step="any" disabled={!v.metric} />}</Field>
          </div>
          <div><p className="mb-2 text-[13px] font-medium">Nichos</p><Chips multiple label="Nichos" options={optionsOf(CONTENT_CATEGORIES)} value={v.niches} onChange={(niches) => setV({ ...v, niches: niches.slice(0, 6) })} /></div>
          <Field label="Cómo usarla" optional>{(p) => <Textarea {...p} name="recommendation" className="min-h-16" maxLength={600} />}</Field>
        </>
      )}
    </ApiForm>
  );
}

export function TrendImport({ columns }: { columns: readonly string[] }) {
  return (
    <Dialog wide title="Importar tendencias" trigger={<Button variant="secondary"><FileUp />Importar CSV</Button>}>
      <CsvImport path="/admin/trends/import" columns={columns} fileName="tendencias-viral-lab.csv" help="Sirve para datos que exportes de herramientas sin API, como TikTok Creative Center. Volvé a importar cada pocos días: con mediciones repetidas se calcula el crecimiento. Separá varios nichos con una barra vertical."
        example={["Nombre", "Descripción en una frase", "TikTok", "Audios virales", "AR", "", "es", "Lifestyle|Vlog", "TikTok Creative Center", "https://ads.tiktok.com/business/creativecenter/", "ranking", "", "", ""]} />
    </Dialog>
  );
}
