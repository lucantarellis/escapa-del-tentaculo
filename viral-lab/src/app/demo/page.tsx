import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Results } from "@/components/results/results";
import { Logo } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/shell/theme";
import { Button } from "@/components/ui/button";
import { Notice, PageHeader } from "@/components/ui/display";
import { CONTENT_CATEGORIES, GOALS, PLATFORMS } from "@/lib/domain";
import { demoDetail } from "@/demo";

export const metadata: Metadata = { title: "Análisis de ejemplo" };

export default function DemoPage() {
  const { video, analysis } = demoDetail();
  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-20 sm:px-8">
      <header className="flex items-center gap-2 py-5"><Link href="/" className="mr-auto rounded-md"><Logo /></Link><ThemeToggle compact /><Button asChild><Link href="/signup">Analizar mi video</Link></Button></header>
      <Notice icon={FlaskConical} className="mb-8" title="Estás viendo la demo">El video es nuestro. Los cortes, el volumen, los tramos y los chequeos se midieron sobre el archivo, y el score lo calculó el mismo código que usa el producto. Las observaciones y las notas son un ejemplo redactado de antemano: en un análisis real las genera la IA para tu video.</Notice>
      <PageHeader eyebrow="Demo" title={video.title} lead={`${PLATFORMS[analysis.platform].label} · ${GOALS[analysis.goal]} · ${CONTENT_CATEGORIES[analysis.category]}`} />
      <Results video={video} analysis={analysis} demo />
    </div>
  );
}
