"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Notice } from "@/components/ui/display";
import { CheckRow, Field, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { Confirm } from "@/components/ui/overlay";
import { api, errorMessage } from "@/lib/api";
import { EVALUATED_CATEGORIES, PLATFORMS, PLATFORM_KEYS, SCORE_CATEGORIES, SIGNAL_KINDS, type EvaluatedCategory, type Platform, type SignalKind } from "@/lib/domain";
import { PLANS, type PlanId } from "@/lib/plans";
import type { ChangeProposal } from "@/lib/types";
import { number } from "@/lib/utils";

function useAction() {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      router.refresh();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

export function SourceSwitch({ id, name, enabled }: { id: string; name: string; enabled: boolean }) {
  const { busy, run } = useAction();
  return <Switch checked={enabled} disabled={busy} aria-label={`Leer ${name}`} onChange={(on) => void run(() => api(`/admin/sources/${id}`, { method: "PATCH", body: { enabled: on } }), on ? "Fuente activada." : "Fuente desactivada.")} />;
}

export function PlanSelect({ userId, plan }: { userId: string; plan: PlanId }) {
  const { run } = useAction();
  return <Select size="sm" aria-label="Plan" className="w-32" value={plan} onChange={(p) => p && void run(() => api(`/admin/users/${userId}`, { method: "PATCH", body: { plan: p } }), "Plan actualizado.")} options={(Object.keys(PLANS) as PlanId[]).map((p) => ({ value: p, label: PLANS[p].name }))} />;
}

export function ScheduleForm({ job, cron, enabled, timezone }: { job: string; cron: string; enabled: boolean; timezone: string }) {
  const [value, setValue] = useState(cron);
  const [on, setOn] = useState(enabled);
  const { busy, run } = useAction();
  const save = (next: { cron: string; enabled: boolean }) => run(() => api(`/admin/jobs/${encodeURIComponent(job)}`, { method: "PATCH", body: next }), "Frecuencia actualizada.");
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void save({ cron: value.trim(), enabled: on }); }}>
      <Field label="Frecuencia (cron)" hint={`Hora de ${timezone.split("/").at(-1)?.replaceAll("_", " ")}`} className="w-52">{(p) => <Input {...p} value={value} onChange={(e) => setValue(e.target.value)} className="h-9 font-mono text-[13px]" spellCheck={false} />}</Field>
      <label className="mb-7 flex items-center gap-2 text-[13px]"><Switch checked={on} disabled={busy} aria-label="Ejecución automática" onChange={async (next) => { setOn(next); if (!(await save({ cron: value.trim(), enabled: next }))) setOn(!next); }} />Automático</label>
      {value.trim() !== cron && <Button type="submit" size="sm" loading={busy} className="mb-7">Guardar</Button>}
    </form>
  );
}

/** Revisión: qué partes de la propuesta se aplican lo elige una persona, una por una. */
export function ReviewChange({ id, proposal, signalTitles }: { id: string; proposal: ChangeProposal | null; signalTitles: Record<string, string> }) {
  const [add, setAdd] = useState<number[]>([]);
  const [retire, setRetire] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const { busy, run } = useAction();
  const send = (action: "approve" | "reject") => run(() => api(`/admin/changes/${id}`, { body: { action, note, newSignals: action === "approve" ? add : [], obsoleteSignalIds: action === "approve" ? retire : [] } }), action === "approve" ? "Cambio aprobado." : "Cambio descartado.");
  const known = proposal?.obsoleteSignalIds.filter((s) => signalTitles[s]) ?? [];
  return (
    <div className="mt-4 rounded-xl bg-sunken p-4 dark:bg-page">
      {proposal && (proposal.newSignals.length > 0 || known.length > 0) && (
        <>
          <p className="flex items-center gap-2 text-sm font-medium">Propuesta <Badge tone="warning">Hipótesis de IA</Badge></p>
          <p className="mt-1 text-[13px] text-muted">Abrí el documento y marcá solo lo que confirmes. Lo que no marques no se aplica.</p>
          <div className="mt-2">
            {proposal.newSignals.map((s, i) => <CheckRow key={i} checked={add.includes(i)} onChange={(on) => setAdd(on ? [...add, i] : add.filter((x) => x !== i))} label={<>Sumar: {s.title} <span className="text-faint">({SIGNAL_KINDS[s.kind as SignalKind] ?? s.kind}, {PLATFORMS[s.platform].label})</span></>} hint={s.description} />)}
            {known.map((s) => <CheckRow key={s} checked={retire.includes(s)} onChange={(on) => setRetire(on ? [...retire, s] : retire.filter((x) => x !== s))} label={`Retirar: ${signalTitles[s]}`} />)}
          </div>
        </>
      )}
      <Field label="Nota de revisión" optional className="mt-3">{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />}</Field>
      <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" loading={busy} onClick={() => send("approve")}>{add.length || retire.length ? "Aprobar y aplicar lo marcado" : "Aprobar sin cambiar señales"}</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => send("reject")}>Descartar</Button></div>
    </div>
  );
}

export function NewDraft({ active }: { active: Platform[] }) {
  const { busy, run } = useAction();
  return <Select size="sm" aria-label="Crear borrador" placeholder={busy ? "Creando…" : "Crear borrador para…"} className="w-60" value="" onChange={(p) => p && void run(() => api("/admin/versions", { body: { platform: p } }), "Borrador creado.")} options={PLATFORM_KEYS.filter((p) => active.includes(p)).map((p) => ({ value: p, label: PLATFORMS[p].label }))} />;
}

export function DraftEditor({ id, label, base, active, changelog }: { id: string; label: string; base: Record<EvaluatedCategory, number>; active: Record<EvaluatedCategory, number>; changelog: string }) {
  const [weights, setWeights] = useState(base);
  const [text, setText] = useState(changelog);
  const [saved, setSaved] = useState(JSON.stringify({ base, changelog }));
  const { busy, run } = useAction();
  const total = EVALUATED_CATEGORIES.reduce((sum, k) => sum + (weights[k] || 0), 0);
  const balanced = Math.abs(total - 100) < 0.01;
  const current = JSON.stringify({ base: weights, changelog: text });
  return (
    <div>
      <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {EVALUATED_CATEGORIES.map((k) => (
          <label key={k} className="flex items-center justify-between gap-3 text-sm"><span>{SCORE_CATEGORIES[k].label}{weights[k] !== active[k] && <span className="ml-1.5 text-[13px] text-accent-ink">antes {number(active[k], 1)}</span>}</span>
            <Input type="number" min={0} max={100} step="0.5" className="h-9 w-20 text-right tabular-nums" value={Number.isNaN(weights[k]) ? "" : weights[k]} onChange={(e) => setWeights({ ...weights, [k]: e.target.valueAsNumber })} /></label>
        ))}
      </div>
      <p className={`mt-3 text-sm tabular-nums ${balanced ? "text-muted" : "text-danger-ink"}`} role="status">Suma {number(total, 1)}. {balanced ? "" : "Tiene que dar 100."}</p>
      <Field label="Qué cambia y por qué" className="mt-4" hint="Queda en el historial y se muestra a quienes usan el laboratorio.">{(p) => <Textarea {...p} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />}</Field>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button size="sm" loading={busy} disabled={!balanced || current === saved} onClick={async () => { if (await run(() => api(`/admin/versions/${id}`, { method: "PATCH", body: { base: weights, changelog: text } }), "Borrador guardado.")) setSaved(current); }}>Guardar borrador</Button>
        <Confirm danger={false} title={`Activar ${label}?`} body="Todos los análisis nuevos de esta plataforma van a usar estos pesos. Los anteriores conservan la versión con la que se calcularon." action="Activar" trigger={<Button size="sm" variant="secondary" disabled={current !== saved || text.trim().length < 10}>Activar versión</Button>}
          onConfirm={async () => { await api(`/admin/versions/${id}/activate`, { method: "POST" }); await run(async () => {}, `${label} está activa.`); }} />
        <Confirm title="Descartar este borrador?" body="La versión activa no cambia." action="Descartar" trigger={<Button size="sm" variant="ghost">Descartar</Button>} onConfirm={async () => { await api(`/admin/versions/${id}`, { method: "DELETE" }); await run(async () => {}, "Borrador descartado."); }} />
      </div>
      {current !== saved && <Notice className="mt-3">Guardá el borrador antes de activarlo.</Notice>}
    </div>
  );
}
