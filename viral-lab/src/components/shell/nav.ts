import { BarChart3, FlaskConical, GitCompareArrows, House, LibraryBig, Radar, Settings, ShieldCheck, TrendingUp, UserRound, type LucideIcon } from "lucide-react";

export interface NavItem { href: string; label: string; short?: string; icon: LucideIcon; match?: (path: string) => boolean }
const under = (prefix: string) => (path: string) => path === prefix || path.startsWith(`${prefix}/`);

const TRENDING = "/intelligence/trending";
export const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Laboratorio",
    items: [
      { href: "/dashboard", label: "Dashboard", short: "Inicio", icon: House },
      { href: "/videos", label: "Biblioteca", icon: LibraryBig, match: under("/videos") },
      { href: "/compare", label: "Comparador A/B", short: "Comparar", icon: GitCompareArrows, match: under("/compare") },
      { href: "/analytics", label: "Estadísticas", icon: BarChart3 },
    ],
  },
  {
    title: "Contexto",
    items: [
      { href: "/intelligence", label: "Viral Intelligence", short: "Intelligence", icon: Radar, match: (p) => under("/intelligence")(p) && !p.startsWith(TRENDING) && !p.startsWith("/intelligence/trends/") },
      { href: TRENDING, label: "Tendencias", icon: TrendingUp, match: (p) => p.startsWith(TRENDING) || p.startsWith("/intelligence/trends/") },
    ],
  },
  {
    title: "Cuenta",
    items: [
      { href: "/profile", label: "Mi perfil creativo", icon: UserRound },
      { href: "/settings", label: "Configuración", icon: Settings },
    ],
  },
];
export const ADMIN_ITEM: NavItem = { href: "/admin", label: "Administración", icon: ShieldCheck, match: under("/admin") };
export const ANALYZE: NavItem = { href: "/analyze", label: "Analizar video", short: "Analizar", icon: FlaskConical };
export const isActive = (item: NavItem, path: string) => (item.match ? item.match(path) : path === item.href);
