import { CircleAlert, CircleCheck, CircleDashed, RadioTower } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/display";
import { marketLabel } from "@/lib/domain";
import { plural, timeAgo } from "@/lib/utils";
import type { EngineStatus } from "@/server/services/intelligence";

/** Por qué no hay datos. Explica qué está conectado en lugar de llenar el hueco. */
export function NoTrends({ status, market, isAdmin, filtered }: { status: EngineStatus; market: string; isAdmin: boolean; filtered: "filters" | "section" | null }) {
  if (filtered && status.trends.total) {
    return (
      <EmptyState icon={RadioTower} title={filtered === "filters" ? "Nada coincide con estos filtros" : "Ninguna tendencia entra en esta sección por ahora"}
        action={filtered === "section" && <Button asChild variant="secondary"><Link href="/intelligence/trending">Ver todas las tendencias</Link></Button>}>
        Hay {plural(status.trends.total, "tendencia vigente", "tendencias vigentes")} para {marketLabel(market)}. {filtered === "filters" ? "Probá con menos filtros." : "Se necesitan mediciones repetidas y una fuente que cubra este tipo de contenido."}
      </EmptyState>
    );
  }
  const { run, lastVerifiedAt } = status.trends;
  return (
    <EmptyState icon={RadioTower} title={`No hay datos actualizados para ${marketLabel(market)}`} action={isAdmin && <><Button asChild><Link href="/admin/jobs">Actualizar ahora</Link></Button><Button asChild variant="secondary"><Link href="/admin/trends">Cargar a mano</Link></Button></>}>
      <p>No mostramos tendencias que no podamos respaldar con una fuente reciente.</p>
      <ul className="mt-3 space-y-1.5">
        <Line ok={status.connections.youtube}>YouTube Data API {status.connections.youtube ? "conectada" : "sin conectar"}</Line>
        <Line ok={status.connections.webResearch}>Investigación web asistida {status.connections.webResearch ? "disponible" : "sin conectar"}</Line>
        <Line ok={run?.status === "succeeded"} warn={run?.status === "failed" || run?.status === "partial"}>{run ? `Última consulta ${timeAgo(run.startedAt)}. ${run.summary}` : "Todavía no se hizo ninguna consulta"}</Line>
        {lastVerifiedAt && <Line warn>Último dato verificado {timeAgo(lastVerifiedAt)}</Line>}
      </ul>
    </EmptyState>
  );
}

export function Line({ ok, warn, children }: { ok?: boolean; warn?: boolean; children: React.ReactNode }) {
  const Icon = ok ? CircleCheck : warn ? CircleAlert : CircleDashed;
  return <li className="flex items-start gap-2"><Icon className={`mt-0.5 size-4 shrink-0 ${ok ? "text-positive-ink" : warn ? "text-warning-ink" : "text-faint"}`} aria-hidden /><span>{children}</span></li>;
}
