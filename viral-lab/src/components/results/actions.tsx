"use client";

import { EllipsisVertical, FileText, Pencil, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Confirm, Dialog, Popover } from "@/components/ui/overlay";
import { api, errorMessage } from "@/lib/api";

export function RetryButton({ analysisId, label = "Reintentar" }: { analysisId: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <Button loading={busy} onClick={async () => {
      setBusy(true);
      try {
        await api(`/analyses/${analysisId}/retry`, { method: "POST" });
        router.refresh();
      } catch (e) {
        toast.error(errorMessage(e));
      }
      setBusy(false);
    }}><RotateCcw />{label}</Button>
  );
}

export function VideoMenu({ videoId, title, analysisId, canReport }: { videoId: string; title: string; analysisId: string | null; canReport: boolean }) {
  const [renaming, setRenaming] = useState(false);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-sunken dark:hover:bg-line [&_svg]:size-4 [&_svg]:text-faint";
  return (
    <>
      <Popover align="end" className="w-56 p-1.5" open={open} onOpenChange={setOpen} trigger={<Button variant="secondary" size="icon" className="size-10" aria-label="Más acciones"><EllipsisVertical /></Button>}>
        <button type="button" className={item} onClick={() => { setOpen(false); setRenaming(true); }}><Pencil />Cambiar título</button>
        <Link href={`/analyze?video=${videoId}`} className={item}><RotateCcw />Volver a analizar</Link>
        {analysisId && canReport && <Link href={`/report/${videoId}?a=${analysisId}`} className={item}><FileText />Informe para imprimir</Link>}
        <Confirm title="Eliminar este video?" action="Eliminar" body="Se borran el archivo, sus fotogramas, todos los análisis y los resultados cargados. No se puede deshacer."
          trigger={<button type="button" className={`${item} text-danger-ink [&_svg]:text-danger-ink`}><Trash2 />Eliminar video</button>}
          onConfirm={async () => {
            await api(`/videos/${videoId}`, { method: "DELETE" });
            toast.success("Video eliminado.");
            router.push("/videos");
            router.refresh();
          }} />
      </Popover>
      <Dialog title="Cambiar título" open={renaming} onOpenChange={setRenaming}>{(close) => <RenameForm videoId={videoId} title={title} onDone={close} />}</Dialog>
    </>
  );
}

function RenameForm({ videoId, title, onDone }: { videoId: string; title: string; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/videos/${videoId}`, { method: "PATCH", body: { title: new FormData(e.currentTarget).get("title") } });
      router.refresh();
      onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-5">
      <Field label="Título" error={error}>{(p) => <Input {...p} name="title" defaultValue={title} maxLength={140} required autoFocus />}</Field>
      <Button type="submit" loading={busy} className="justify-self-end">Guardar</Button>
    </form>
  );
}
