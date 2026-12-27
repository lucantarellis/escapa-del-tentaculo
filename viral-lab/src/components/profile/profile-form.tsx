"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { Chips, Field, Input, Textarea, optionsOf } from "@/components/ui/form";
import { api, errorMessage } from "@/lib/api";
import { CONTENT_CATEGORIES, GOALS, PLATFORMS, SINGLE_PLATFORMS, type ContentCategory, type Goal, type SinglePlatform } from "@/lib/domain";

export interface ProfileValues { niche: string; contentCategories: ContentCategory[]; audience: string; goals: Goal[]; visualStyle: string; tone: string; personality: string; preferences: string; writingRules: string; platforms: SinglePlatform[] }

const TEXTS = [
  ["audience", "A quién le hablás", "Edad, contexto, qué necesita y qué le cuesta.", 400],
  ["visualStyle", "Estilo visual", "Luz, colores, tipo de planos, referencias.", 400],
  ["tone", "Tono", "Cómo sonás cuando hablás o escribís.", 400],
  ["personality", "Personalidad", "Qué te hace reconocible.", 400],
  ["preferences", "Preferencias", "Qué hacés siempre, qué no harías nunca, con qué grabás.", 600],
  ["writingRules", "Reglas de escritura", "Se respetan en guiones, hooks, CTA y descripciones. Por ejemplo: sin emojis, siempre de vos.", 600],
] as const;

export function ProfileForm({ initial }: { initial: ProfileValues }) {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const set = <K extends keyof ProfileValues>(k: K, v: ProfileValues[K]) => setValues({ ...values, [k]: v });
  const dirty = JSON.stringify(values) !== JSON.stringify(saved);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/profile", { method: "PATCH", body: values });
      setSaved(values);
      toast.success("Perfil guardado. Se usa desde el próximo análisis.");
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="grid gap-8">
      <Field label="Nicho" hint="En una frase, de qué tratan tus videos.">{(p) => <Input {...p} value={values.niche} maxLength={160} onChange={(e) => set("niche", e.target.value)} placeholder="Por ejemplo: huerta en balcones chicos" />}</Field>
      <Group label="Categorías" hint="Definen qué tendencias, alertas y oportunidades ves."><Chips multiple label="Categorías" options={optionsOf(CONTENT_CATEGORIES)} value={values.contentCategories} onChange={(v) => set("contentCategories", v)} /></Group>
      <Group label="Plataformas"><Chips multiple label="Plataformas" options={SINGLE_PLATFORMS.map((v) => ({ value: v, label: PLATFORMS[v].label }))} value={values.platforms} onChange={(v) => set("platforms", v)} /></Group>
      <Group label="Objetivos" hint="El primero que elijas viene marcado al analizar."><Chips multiple label="Objetivos" options={optionsOf(GOALS)} value={values.goals} onChange={(v) => set("goals", v)} /></Group>
      <div className="grid gap-6 sm:grid-cols-2">
        {TEXTS.map(([key, label, hint, max]) => <Field key={key} label={label} hint={hint}>{(p) => <Textarea {...p} value={values[key]} maxLength={max} onChange={(e) => set(key, e.target.value)} />}</Field>)}
      </div>
      {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
      <div className="flex items-center gap-4"><Button type="submit" loading={busy} disabled={!dirty}>Guardar perfil</Button><span className="text-[13px] text-faint" aria-live="polite">{dirty ? "Tenés cambios sin guardar." : "Todo guardado."}</span></div>
    </form>
  );
}

const Group = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => <div className="grid gap-2.5"><div><p className="text-[13px] font-medium">{label}</p>{hint && <p className="text-[13px] text-faint">{hint}</p>}</div>{children}</div>;
