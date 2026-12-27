import { Film, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/display";
import { VerdictStrip } from "@/components/video/verdict";
import { CONTENT_CATEGORIES, PLATFORMS } from "@/lib/domain";
import { clock, shortDate } from "@/lib/utils";
import type { LibraryItem } from "@/server/services/library";

export function VideoCard({ item }: { item: LibraryItem }) {
  const a = item.analysis;
  const running = a?.status === "queued" || a?.status === "processing";
  return (
    <Link href={`/videos/${item.id}`} className="group block min-w-0 rounded-card">
      <div className="relative aspect-[4/5] overflow-hidden rounded-card border bg-sunken dark:bg-line">
        {item.thumbnailUrl ? <img src={item.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover object-[50%_28%] transition-transform duration-500 group-hover:scale-[1.03]" /> : <Film className="absolute inset-0 m-auto size-6 text-faint" aria-hidden />}
        {item.durationSec !== null && <span className="timecode absolute top-2.5 right-2.5 rounded-md bg-[#0c0c12]/70 px-1.5 py-0.5 text-white">{clock(item.durationSec)}</span>}
        {a?.score != null && <span className="absolute bottom-2.5 left-2.5 rounded-lg bg-white px-2 py-0.5 font-display text-lg font-semibold text-[#191923] tabular-nums shadow">{a.score}<span className="sr-only"> puntos</span></span>}
        {running && <span className="absolute inset-x-2.5 bottom-2.5 flex items-center gap-2 rounded-lg bg-[#0c0c12]/75 px-2.5 py-1.5 text-[13px] text-white"><LoaderCircle className="size-3.5 animate-spin" aria-hidden />Analizando</span>}
      </div>
      <VerdictStrip segments={item.strip} className="mt-2.5 h-1.5" />
      <h3 className="mt-2.5 truncate font-sans text-sm font-medium tracking-normal group-hover:text-accent-ink">{item.title}</h3>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-faint">
        {a ? <>{PLATFORMS[a.platform].label} · {CONTENT_CATEGORIES[a.category]}</> : "Sin analizar"} · {shortDate(item.createdAt)}
        {a?.status === "failed" && <Badge tone="danger">Falló</Badge>}{a?.status === "technical_only" && <Badge tone="warning">Solo medición</Badge>}
      </p>
    </Link>
  );
}
