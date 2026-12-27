import type { Metadata } from "next";
import { PlanSelect } from "@/components/admin/controls";
import { Badge, Notice, PageHeader } from "@/components/ui/display";
import { shortDate } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";
import { listUsers } from "@/server/services/admin";

export const metadata: Metadata = { title: "Cuentas" };

export default async function UsersPage() {
  await requireAdmin();
  const users = await listUsers();
  return (
    <>
      <PageHeader title="Cuentas" lead="Desde acá no se ven los videos ni los análisis de nadie." />
      <Notice className="mb-6">Los pagos no están conectados, así que los planes se asignan a mano.</Notice>
      <div className="card relative overflow-x-auto">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="border-b text-[13px] text-faint"><tr>{["Persona", "Alta", "Análisis", "Plan"].map((h) => <th key={h} scope="col" className="px-5 py-3 font-normal">{h}</th>)}</tr></thead>
          <tbody>{users.map((u) => <tr key={u.id} className="border-b last:border-0"><th scope="row" className="px-5 py-3 font-medium">{u.name} {u.role === "admin" && <Badge tone="accent">Admin</Badge>}<span className="block text-[13px] font-normal text-faint">{u.email}</span></th><td className="px-5 text-muted">{shortDate(u.createdAt, { day: "numeric", month: "short", year: "numeric" })}</td><td className="px-5 tabular-nums">{u.analyses}</td><td className="px-5"><PlanSelect userId={u.id} plan={u.plan} /></td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
