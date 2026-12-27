import { Film, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { VideoCard } from "@/components/library/video-card";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { UrlFilters } from "@/components/ui/url-filters";
import { CONTENT_CATEGORIES, GOALS, PLATFORMS } from "@/lib/domain";
import { plural } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { hasVideos, librarySchema, listLibrary } from "@/server/services/library";

export const metadata: Metadata = { title: "Biblioteca" };
const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

export default async function LibraryPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const user = await requireUser();
  const raw = await searchParams;
  const query = librarySchema.parse(raw);
  const { items, total, pages } = await listLibrary(user.id, query);
  if (!total && !(await hasVideos(user.id))) {
    return (
      <>
        <PageHeader title="Biblioteca" lead="Todos tus videos, con cada análisis que les hiciste." />
        <EmptyState icon={Film} title="Tu biblioteca está vacía" action={<Button asChild><Link href="/analyze">Analizar un video</Link></Button>}>Cada video que analices queda acá, con su score, su historial y sus resultados reales.</EmptyState>
      </>
    );
  }
  const link = (page: number) => `/videos?${new URLSearchParams({ ...raw, page: String(page) })}`;
  return (
    <>
      <PageHeader title="Biblioteca" lead={plural(total, "video", "videos")} actions={<Button asChild variant="secondary"><Link href="/compare">Comparar versiones</Link></Button>} />
      <UrlFilters search="Buscar por título" filters={[
        { key: "platform", label: "Plataforma", any: "Todas las plataformas", options: options(Object.fromEntries(Object.entries(PLATFORMS).map(([k, v]) => [k, v.label]))) },
        { key: "category", label: "Categoría", any: "Todas las categorías", options: options(CONTENT_CATEGORIES) },
        { key: "goal", label: "Objetivo", any: "Todos los objetivos", options: options(GOALS) },
        { key: "minScore", label: "Score mínimo", any: "Cualquier score", options: options({ 40: "Desde 40", 60: "Desde 60", 75: "Desde 75", 88: "Desde 88" }) },
        { key: "sort", label: "Orden", fallback: "recent", options: options({ recent: "Más recientes", oldest: "Más antiguos", score_desc: "Mejor score", score_asc: "Menor score", title: "Por título" }) },
      ]} />
      {items.length ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{items.map((item) => <VideoCard key={item.id} item={item} />)}</div>
      ) : <EmptyState icon={SearchX} title="Ningún video coincide">Probá con otro título o sacá algún filtro.</EmptyState>}
      {pages > 1 && (
        <nav aria-label="Páginas" className="mt-10 flex items-center justify-center gap-4 text-sm">
          {query.page > 1 && <Button asChild variant="secondary" size="sm"><Link href={link(query.page - 1)}>Anterior</Link></Button>}
          <span className="text-faint">Página {query.page} de {pages}</span>
          {query.page < pages && <Button asChild variant="secondary" size="sm"><Link href={link(query.page + 1)}>Siguiente</Link></Button>}
        </nav>
      )}
    </>
  );
}
