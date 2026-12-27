import { UrlFilters, type FilterDef } from "@/components/ui/url-filters";
import { CONTENT_CATEGORIES, GLOBAL_MARKET, MARKETS, TREND_CATEGORIES, TREND_PLATFORMS, TREND_STATES, marketLabel, type Market, type TrendCategory } from "@/lib/domain";

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));
const LANGUAGES = { es: "Español", en: "Inglés", pt: "Portugués" };

export function TrendFilters({ market, cities, categories, hideState }: { market: Market; cities: string[]; categories?: TrendCategory[]; hideState?: boolean }) {
  const kinds = categories ? Object.fromEntries(categories.map((c) => [c, TREND_CATEGORIES[c]])) : TREND_CATEGORIES;
  const filters: FilterDef[] = [
    { key: "market", label: "Mercado", fallback: market, options: options(Object.fromEntries(Object.entries(MARKETS).map(([k, v]) => [k, v.label]))) },
    { key: "scope", label: "Alcance", any: "Locales y globales", options: options({ local: "Solo de este mercado", global: marketLabel(GLOBAL_MARKET), all: "Todos los mercados" }) },
    { key: "platform", label: "Plataforma", any: "Todas las plataformas", options: options(TREND_PLATFORMS) },
    { key: "niche", label: "Nicho", any: "Todos los nichos", options: options(CONTENT_CATEGORIES) },
    ...(Object.keys(kinds).length > 1 ? [{ key: "category", label: "Categoría", any: "Todas las categorías", options: options(kinds) }] : []),
    ...(hideState ? [] : [{ key: "state", label: "Estado", any: "Cualquier estado", options: options({ ...TREND_STATES, unknown: "Sin clasificar" }) }]),
    { key: "language", label: "Idioma", any: "Todos los idiomas", options: options(LANGUAGES) },
    ...(cities.length ? [{ key: "city", label: "Ciudad", any: "Todas las ciudades", options: options(Object.fromEntries(cities.map((c) => [c, c]))) }] : []),
    { key: "days", label: "Fecha", any: "Cualquier fecha", options: options({ 1: "Últimas 24 horas", 7: "Últimos 7 días", 30: "Últimos 30 días", 90: "Últimos 90 días" }) },
  ];
  return <UrlFilters search="Buscar tendencia" filters={filters} />;
}
