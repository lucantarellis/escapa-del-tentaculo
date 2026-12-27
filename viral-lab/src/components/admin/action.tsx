"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { ApiError, api, errorMessage } from "@/lib/api";

/** Botón que ejecuta una acción de la API y refresca la página. */
export function ActionButton({ path, method = "POST", body, success, children, ...props }: Omit<ButtonProps, "onClick"> & { path: string; method?: string; body?: unknown; success: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <Button size="sm" variant="secondary" {...props} loading={busy} onClick={async () => {
      setBusy(true);
      try {
        await api(path, { method, body });
        toast.success(success);
        router.refresh();
      } catch (e) {
        toast.error(errorMessage(e));
      }
      setBusy(false);
    }}>{children}</Button>
  );
}

/** Formulario contra la API: errores por campo, estado de envío y refresco. */
export function ApiForm({ path, method = "POST", read, success, submit = "Guardar", onDone, children }: {
  path: string; method?: string; read: (data: FormData) => unknown; success: string; submit?: string; onDone?: () => void; children: (errorOf: (field: string) => string | null) => ReactNode;
}) {
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api(path, { method, body: read(data) });
      toast.success(success);
      router.refresh();
      onDone?.();
    } catch (err) {
      setError({ field: err instanceof ApiError ? err.field : undefined, message: errorMessage(err) });
    }
    setBusy(false);
  };
  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      {children((f) => (error?.field === f ? error.message : null))}
      {error && <Notice tone="danger"><span role="alert">{error.message}</span></Notice>}
      <Button type="submit" loading={busy} className="justify-self-end">{submit}</Button>
    </form>
  );
}
