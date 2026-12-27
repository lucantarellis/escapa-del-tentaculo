"use client";

import { RotateCcw, ServerCrash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/display";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState icon={ServerCrash} title="Esta pantalla no cargó" action={<Button onClick={reset}><RotateCcw />Reintentar</Button>}>
      Falló algo de nuestro lado. Tus videos y análisis están guardados.
    </EmptyState>
  );
}
