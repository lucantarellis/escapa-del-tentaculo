import { Check, CircleCheck, CircleDashed } from "lucide-react";
import type { Metadata } from "next";
import { AlertsForm, MarketForm, NameForm, PasswordDialog } from "@/components/profile/settings-forms";
import { ThemeToggle } from "@/components/shell/theme";
import { Badge, PageHeader } from "@/components/ui/display";
import { CREDIT_COST, PLANS, type PlanId } from "@/lib/plans";
import { cn, longDate, number } from "@/lib/utils";
import { capabilities } from "@/server/ai";
import { requireUser } from "@/server/auth";
import { getAlertPreferences, getProfile } from "@/server/services/profile";
import { usageSummary } from "@/server/services/usage";

export const metadata: Metadata = { title: "Configuración" };

export default async function SettingsPage() {
  const user = await requireUser();
  const [profile, alerts, usage] = await Promise.all([getProfile(user.id), getAlertPreferences(user.id), usageSummary(user.id)]);
  const caps = capabilities();
  const now = new Date();
  const renews = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 12));
  const services = [
    { name: "Análisis con IA", ready: caps.ai.ready, on: `${caps.ai.provider} · ${caps.ai.model}`, off: `Falta ${caps.ai.needs}. Sin esto no hay score ni optimizador.` },
    { name: "Transcripción de voz", ready: caps.transcription.ready, on: caps.transcription.provider ?? "", off: "Falta DEEPGRAM_API_KEY, OPENAI_API_KEY o whisper.cpp. Sin esto no se evalúa lo que se dice." },
    { name: "Tendencias de YouTube", ready: caps.youtube, on: "YouTube Data API", off: "Falta YOUTUBE_API_KEY." },
    { name: "Investigación web de formatos", ready: caps.webResearch, on: "Búsqueda web del proveedor de IA", off: "Disponible con el proveedor Anthropic." },
  ];
  return (
    <>
      <PageHeader title="Configuración" />
      <div className="max-w-4xl divide-y border-y [&>section]:py-10">
        <Block id="cuenta" title="Cuenta" lead={user.email}><div className="grid gap-6"><NameForm name={user.name} /><div><PasswordDialog /></div><div className="flex items-center gap-4"><span className="text-[13px] font-medium">Apariencia</span><div className="w-64"><ThemeToggle /></div></div></div></Block>
        <Block id="mercado" title="Mercado" lead="Desde dónde mirás las tendencias."><MarketForm market={profile.market} /></Block>
        <Block id="plan" title="Plan y uso" lead={`Los créditos se renuevan el ${longDate(renews)}.`}>
          <div className="mb-8">
            <div className="flex items-baseline justify-between text-sm"><span><span className="font-display text-2xl font-semibold tabular-nums">{number(usage.used)}</span> <span className="text-muted">de {number(usage.limit)} créditos usados</span></span><Badge tone="accent">Plan {PLANS[usage.plan].name}</Badge></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Créditos usados" aria-valuenow={usage.used} aria-valuemin={0} aria-valuemax={usage.limit}><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }} /></div>
            <p className="mt-2 text-[13px] text-faint">Un análisis usa {CREDIT_COST.analysis}, cada herramienta del optimizador {CREDIT_COST.optimization} y una comparación {CREDIT_COST.comparison}. Si algo falla, los créditos vuelven.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {(Object.keys(PLANS) as PlanId[]).map((id) => {
              const plan = PLANS[id], current = id === usage.plan;
              return (
                <div key={id} className={cn("rounded-card border p-5", current ? "border-accent" : "bg-surface")}>
                  <h3 className="flex items-center justify-between text-lg font-semibold">{plan.name}{current && <Badge tone="accent">Actual</Badge>}</h3>
                  <p className="mt-1 text-[13px] text-muted">{plan.tagline}</p>
                  <ul className="mt-4 space-y-2 text-sm">{plan.includes.map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-positive-ink" aria-hidden />{i}</li>)}{plan.upcoming.map((i) => <li key={i} className="flex gap-2 text-faint"><CircleDashed className="mt-0.5 size-4 shrink-0" aria-hidden />{i} (en desarrollo)</li>)}</ul>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-[13px] text-faint">Los pagos todavía no están habilitados. El cambio de plan lo hace quien administra VIRAL LAB.</p>
        </Block>
        <Block id="alertas" title="Alertas" lead="Qué novedades querés que te avisemos dentro de la app."><AlertsForm initial={alerts} profileCategories={profile.contentCategories} /></Block>
        <Block id="proveedores" title="Conexiones" lead={user.role === "admin" ? "Se configuran con variables de entorno en el servidor. Está explicado en docs/PROVEEDORES.md." : "Qué servicios tiene conectados este laboratorio."}>
          <ul className="divide-y border-y text-sm">{services.map((s) => <li key={s.name} className="flex items-start gap-3 py-3.5">{s.ready ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-positive-ink" aria-label="Conectado" /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-faint" aria-label="Sin conectar" />}<span><span className="font-medium">{s.name}</span><span className="block text-[13px] text-muted">{s.ready ? s.on : user.role === "admin" ? s.off : "Sin conectar."}</span></span></li>)}</ul>
        </Block>
        <Block id="privacidad" title="Privacidad" lead="Qué pasa con tus videos.">
          <ul className="list-disc space-y-2 pl-4 text-sm text-muted marker:text-line-strong">
            <li>Son privados. Los enlaces a los archivos se firman y vencen a las pocas horas.</li>
            <li>{caps.ai.ready ? `Para analizarlos se envían fotogramas y la transcripción a ${caps.ai.provider}.` : "Hoy no se envía nada a terceros porque no hay un proveedor de IA conectado."}{caps.transcription.ready && caps.transcription.provider !== "whispercpp" && ` El audio se envía a ${caps.transcription.provider} para transcribirlo.`}</li>
            <li>VIRAL LAB no los usa para entrenar modelos.</li>
            <li>Al eliminar un video se borran el archivo, los fotogramas, los análisis y los resultados cargados.</li>
          </ul>
        </Block>
      </div>
    </>
  );
}

function Block({ id, title, lead, children }: { id: string; title: string; lead: string; children: React.ReactNode }) {
  return <section id={id} className="grid scroll-mt-20 gap-x-10 gap-y-6 lg:grid-cols-[200px_minmax(0,1fr)]"><div><h2 className="text-[17px] font-semibold">{title}</h2><p className="mt-1 text-[13px] break-words text-faint">{lead}</p></div><div className="min-w-0">{children}</div></section>;
}
