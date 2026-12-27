"use client";

import { Download, FileUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { Button } from "./button";
import { Notice } from "./display";

interface Outcome { saved?: number; created?: number; updated?: number; errors: { line: number; message: string }[] }

/** Importación fila por fila: lo que entra, entra; lo que falla se explica con su número de línea. */
export function CsvImport({ path, columns, example, fileName, help }: { path: string; columns: readonly string[]; example: string[]; fileName: string; help: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const template = () => {
    const quote = (v: string) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
    const url = URL.createObjectURL(new Blob([`\uFEFF${columns.join(",")}\n${example.map(quote).join(",")}\n`], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: fileName }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setOutcome(null);
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error("size");
      setOutcome(await api<Outcome>(path, { body: { csv: await file.text() } }));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.message === "size" ? "El archivo puede pesar hasta 2 MB." : errorMessage(e));
    }
    setBusy(false);
  };
  const ok = outcome ? (outcome.saved ?? (outcome.created ?? 0) + (outcome.updated ?? 0)) : 0;
  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted">{help}</p>
      <div><p className="mb-1.5 text-[13px] font-medium">Columnas</p><p className="font-mono text-xs leading-relaxed break-words text-muted">{columns.join(", ")}</p></div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => input.current?.click()} loading={busy}><FileUp />Elegir archivo CSV</Button>
        <Button variant="secondary" onClick={template}><Download />Descargar plantilla</Button>
        <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-label="Archivo CSV" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
      {outcome && (
        <Notice tone={outcome.errors.length ? "warning" : "positive"} title={ok === 1 ? "Se guardó 1 fila" : `Se guardaron ${ok} filas`}>
          {outcome.errors.length > 0 && <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto">{outcome.errors.map((e) => <li key={`${e.line}-${e.message}`}>Línea {e.line}: {e.message}</li>)}</ul>}
        </Notice>
      )}
    </div>
  );
}
