"use client";

import { FileUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CsvImport } from "@/components/ui/csv-import";
import { Confirm, Dialog } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import type { CompletedAnalysis } from "@/server/services/library";
import { PublicationForm, type PublicationValues } from "./publication-form";

type Analyses = Pick<CompletedAnalysis, "id" | "title" | "platform" | "createdAt">[];

export function AnalyticsActions({ analyses, columns }: { analyses: Analyses; columns: readonly string[] }) {
  return (
    <>
      <Dialog wide title="Importar resultados" trigger={<Button variant="secondary"><FileUp />Importar CSV</Button>}>
        <CsvImport path="/publications/import" columns={columns} fileName="resultados-viral-lab.csv" help="Cada fila se une a tu video por el título exacto que tiene en la biblioteca. Si ya habías cargado ese video y esa plataforma, se actualiza."
          example={[analyses[0]?.title ?? "Título del video", "instagram", new Date().toISOString().slice(0, 10), "", "", "", "", "", "", "", "", "", "", ""]} />
      </Dialog>
      <Dialog wide title="Cargar resultados" description="Los números que te muestra la plataforma después de publicar." trigger={<Button><Plus />Cargar resultados</Button>}>
        {(close) => <PublicationForm analyses={analyses} onDone={close} />}
      </Dialog>
    </>
  );
}

export function RowActions({ id, values, analyses }: { id: string; values: PublicationValues; analyses: Analyses }) {
  const router = useRouter();
  return (
    <span className="flex justify-end">
      <Dialog wide title="Actualizar resultados" trigger={<Button variant="ghost" size="icon" aria-label="Actualizar resultados"><Pencil /></Button>}>{(close) => <PublicationForm analyses={analyses} initial={values} onDone={close} />}</Dialog>
      <Confirm title="Borrar estos resultados?" body="El video y su análisis quedan intactos. Tus insights se recalculan sin estos datos." action="Borrar" trigger={<Button variant="ghost" size="icon" aria-label="Borrar resultados"><Trash2 /></Button>}
        onConfirm={async () => { await api(`/publications/${id}`, { method: "DELETE" }); toast.success("Resultados borrados."); router.refresh(); }} />
    </span>
  );
}
