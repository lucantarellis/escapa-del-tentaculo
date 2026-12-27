import { RadioTower } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/admin/action";
import { TrendDialog, TrendImport } from "@/components/admin/forms";
import { ReliabilityBadge, StateBadge } from "@/components/intelligence/provenance";
import { Badge, EmptyState, PageHeader } from "@/components/ui/display";
import { TREND_CATEGORIES, TREND_PLATFORMS, marketLabel } from "@/lib/domain";
import { timeAgo } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/db";
import { TREND_CSV_COLUMNS } from "@/server/services/admin";

export const metadata: Metadata = { title: "Tendencias cargadas" };

export default async function AdminTrendsPage() {
  await requireAdmin();
  const trends = await db().query.trends.findMany({ orderBy: (t, { desc }) => desc(t.lastVerifiedAt), limit: 200 });
  return (
    <>
      <PageHeader title="Tendencias" lead="Todo lo que el motor tiene guardado, de cualquier mercado. Lo que venga de investigación asistida entra como hipótesis hasta que lo confirmes." actions={<><TrendImport columns={TREND_CSV_COLUMNS} /><TrendDialog /></>} />
      {trends.length ? (
        <div className="card relative overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b text-[13px] text-faint"><tr>{["Tendencia", "Mercado", "Estado", "Confiabilidad", "Verificada", ""].map((h, i) => <th key={i} scope="col" className="px-4 py-3 font-normal">{h || <span className="sr-only">Acciones</span>}</th>)}</tr></thead>
            <tbody>
              {trends.map((t) => (
                <tr key={t.id} className="border-b last:border-0">
                  <th scope="row" className="max-w-72 px-4 py-3 font-medium"><Link href={`/intelligence/trends/${t.id}`} className="block truncate underline-offset-4 hover:underline">{t.name}</Link><span className="block text-[13px] font-normal text-faint">{TREND_CATEGORIES[t.category]} · {TREND_PLATFORMS[t.platform]} · {t.sourceName}</span></th>
                  <td className="px-4">{marketLabel(t.country)}</td><td className="px-4">{t.status === "obsolete" ? <Badge>Obsoleta</Badge> : <StateBadge state={t.state} />}</td><td className="px-4"><ReliabilityBadge value={t.reliability} /></td><td className="px-4 whitespace-nowrap text-muted">{timeAgo(t.lastVerifiedAt)}</td>
                  <td className="px-4"><div className="flex justify-end gap-1">
                    {t.reliability === "hypothesis" && t.status === "active" && <ActionButton path={`/admin/trends/${t.id}`} method="PATCH" body={{ reliability: "observation" }} success="Confirmada como observación.">Confirmar</ActionButton>}
                    {t.status === "active" ? <ActionButton variant="ghost" path={`/admin/trends/${t.id}`} method="PATCH" body={{ status: "obsolete" }} success="Marcada como obsoleta.">Marcar obsoleta</ActionButton> : <ActionButton variant="ghost" path={`/admin/trends/${t.id}`} method="PATCH" body={{ status: "active" }} success="Vigente otra vez.">Restaurar</ActionButton>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState icon={RadioTower} title="Todavía no hay tendencias">Se completan con las APIs conectadas, con un CSV exportado de otra herramienta o cargándolas a mano.</EmptyState>}
    </>
  );
}
