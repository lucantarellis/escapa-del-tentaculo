// Fuera de forms.tsx porque lo usan también páginas del servidor, y un módulo "use client" no exporta valores hacia ahí.
export const SOURCE_TYPES = { newsroom: "Newsroom", support: "Centro de ayuda", guidelines: "Normas", creators: "Para creadores", business: "Para empresas", transparency: "Transparencia", report: "Informe", agency: "Agencia", api: "API", feed: "Feed", other: "Otra" };
export const ADAPTERS = { rss: "Feed RSS o Atom", webpage: "Página pública", manual: "Carga manual" };
