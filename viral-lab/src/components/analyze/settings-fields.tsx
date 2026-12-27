"use client";

import { Chips, Field, Select, Textarea, optionsOf } from "@/components/ui/form";
import { AUDIENCES, CONTENT_CATEGORIES, GOALS, MARKETS, PLATFORMS, type Audience, type ContentCategory, type Goal, type Market, type Platform } from "@/lib/domain";

export interface Settings { platform: Platform; goal: Goal; category: ContentCategory | ""; audience: Audience; intent: string; market: Market }

export function SettingsFields({ value, onChange, locked, errors }: { value: Settings; onChange: (v: Settings) => void; locked?: boolean; errors?: { category?: string } }) {
  const set = <K extends keyof Settings>(key: K, v: Settings[K]) => onChange({ ...value, [key]: v });
  return (
    <div className="grid gap-7">
      <Group label="Dónde lo vas a publicar"><fieldset disabled={locked}><Chips label="Plataforma" options={optionsOf(PLATFORMS)} value={[value.platform]} onChange={([v]) => set("platform", v)} /></fieldset></Group>
      <Group label="Qué querés lograr"><fieldset disabled={locked}><Chips label="Objetivo" options={optionsOf(GOALS)} value={[value.goal]} onChange={([v]) => set("goal", v)} /></fieldset></Group>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Categoría" error={errors?.category}>{(p) => <Select {...p} value={value.category} onChange={(v) => set("category", v)} options={optionsOf(CONTENT_CATEGORIES)} placeholder="Elegí la más cercana" />}</Field>
        <Field label="Mercado" hint="Define qué tendencias se comparan.">{(p) => <Select {...p} value={value.market} onChange={(v) => v && set("market", v)} options={optionsOf(MARKETS)} />}</Field>
      </div>
      <Group label="A quién le hablás"><Chips label="Audiencia" options={optionsOf(AUDIENCES)} value={[value.audience]} onChange={([v]) => set("audience", v)} /></Group>
      <Field label="Qué querés transmitir" optional hint="Ayuda a juzgar el video por lo que se propone y no por una fórmula.">
        {(p) => <Textarea {...p} value={value.intent} onChange={(e) => set("intent", e.target.value)} maxLength={1000} placeholder="Por ejemplo: que se sienta cercano y que quede claro que cualquiera puede hacerlo en su casa." />}
      </Field>
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-2.5"><p className="text-[13px] font-medium">{label}</p>{children}</div>;
}
