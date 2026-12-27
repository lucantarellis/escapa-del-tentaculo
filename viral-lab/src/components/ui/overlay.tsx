"use client";

import { X } from "lucide-react";
import { AlertDialog, Dialog as RDialog, Popover as RPopover, Tooltip as RTooltip } from "radix-ui";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "./button";

const overlay = "fixed inset-0 z-50 bg-[#191923]/40 backdrop-blur-[2px] data-[state=open]:animate-[fade_.15s_ease-out]";
const panel = "fixed top-1/2 left-1/2 z-50 max-h-[88dvh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border bg-surface p-6 shadow-pop";

export function Dialog({ trigger, title, description, children, open, onOpenChange, wide }: {
  trigger?: ReactNode; title: string; description?: ReactNode; children: ReactNode | ((close: () => void) => ReactNode); open?: boolean; onOpenChange?: (v: boolean) => void; wide?: boolean;
}) {
  const [inner, setInner] = useState(false);
  const isOpen = open ?? inner;
  const set = onOpenChange ?? setInner;
  return (
    <RDialog.Root open={isOpen} onOpenChange={set}>
      {trigger && <RDialog.Trigger asChild>{trigger}</RDialog.Trigger>}
      <RDialog.Portal>
        <RDialog.Overlay className={overlay} />
        <RDialog.Content className={cn(panel, wide ? "max-w-2xl" : "max-w-md")} {...(!description && { "aria-describedby": undefined })}>
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <RDialog.Title className="text-lg font-semibold">{title}</RDialog.Title>
              {description && <RDialog.Description className="mt-1 text-sm text-muted">{description}</RDialog.Description>}
            </div>
            <RDialog.Close asChild><Button variant="ghost" size="icon" aria-label="Cerrar" className="-mt-1.5 -mr-2"><X /></Button></RDialog.Close>
          </div>
          {typeof children === "function" ? children(() => set(false)) : children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

/** Confirmación para acciones que no se deshacen. Se queda abierta si la acción falla. */
export function Confirm({ trigger, title, body, action, onConfirm, danger = true }: { trigger: ReactNode; title: string; body: ReactNode; action: string; onConfirm: () => Promise<unknown>; danger?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await onConfirm();
      setOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlay} />
        <AlertDialog.Content className={cn(panel, "max-w-md")}>
          <AlertDialog.Title className="text-lg font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-muted">{body}</AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild><Button variant="secondary">Cancelar</Button></AlertDialog.Cancel>
            <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={run}>{action}</Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function Tooltip({ children, content }: { children: ReactNode; content: ReactNode }) {
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content sideOffset={6} collisionPadding={12} className="z-60 max-w-72 rounded-lg bg-ink px-3 py-2 text-[13px] leading-snug text-page shadow-pop">{content}</RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}
export const TooltipProvider = ({ children }: { children: ReactNode }) => <RTooltip.Provider delayDuration={250}>{children}</RTooltip.Provider>;

/** Ayuda contextual. Es un botón para que también funcione con teclado y al tocar en el teléfono. */
export function Hint({ children, label = "Más información" }: { children: ReactNode; label?: string }) {
  return (
    <Popover trigger={<button type="button" aria-label={label} className="inline-grid size-4 place-items-center rounded-full border border-line-strong text-[10px] font-semibold text-faint hover:border-accent hover:text-accent-ink">?</button>}>
      <div className="max-w-72 p-3 text-[13px] leading-relaxed text-muted">{children}</div>
    </Popover>
  );
}

export function Popover({ trigger, children, align = "center", open, onOpenChange, className }: { trigger: ReactNode; children: ReactNode; align?: "start" | "center" | "end"; open?: boolean; onOpenChange?: (v: boolean) => void; className?: string }) {
  return (
    <RPopover.Root open={open} onOpenChange={onOpenChange}>
      <RPopover.Trigger asChild>{trigger}</RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content align={align} sideOffset={8} collisionPadding={12} className={cn("z-50 rounded-xl border bg-surface shadow-pop", className)}>{children}</RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}
