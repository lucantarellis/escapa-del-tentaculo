import { Tabs } from "@/components/intelligence/tabs";
import { requireAdmin } from "@/server/auth";

const TABS = [
  { href: "/admin", label: "Resumen" }, { href: "/admin/changes", label: "Revisión de cambios" }, { href: "/admin/sources", label: "Fuentes" }, { href: "/admin/signals", label: "Señales" },
  { href: "/admin/trends", label: "Tendencias" }, { href: "/admin/scoring", label: "Versiones de scoring" }, { href: "/admin/jobs", label: "Procesos" }, { href: "/admin/users", label: "Cuentas" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <><Tabs items={TABS} label="Administración" />{children}</>;
}
