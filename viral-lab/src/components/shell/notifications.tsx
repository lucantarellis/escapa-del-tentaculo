"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Popover } from "@/components/ui/overlay";
import { api } from "@/lib/api";
import { cn, timeAgo } from "@/lib/utils";

export interface Notification { id: string; kind: string; title: string; body: string; href: string | null; readAt: Date | string | null; createdAt: Date | string }
interface Inbox { items: Notification[]; unread: number }

const EVERY_MS = 20_000;
const FINISHED = ["analysis_done", "analysis_failed", "comparison_done"];

export function Notifications({ initial }: { initial: Inbox }) {
  const [inbox, setInbox] = useState(initial);
  const [open, setOpen] = useState(false);
  const known = useRef(new Set(initial.items.map((n) => n.id)));
  const router = useRouter();

  // Los trabajos siguen en segundo plano: cuando uno termina se avisa desde cualquier pantalla.
  useEffect(() => {
    const tick = async () => {
      if (document.hidden) return;
      const next = await api<Inbox>("/notifications").catch(() => null);
      if (!next) return;
      const fresh = next.items.filter((n) => !known.current.has(n.id));
      fresh.forEach((n) => known.current.add(n.id));
      setInbox(next);
      if (!fresh.length) return;
      // En escritorio y móvil hay dos campanas montadas; solo la visible muestra el aviso.
      for (const n of fresh.filter((f) => FINISHED.includes(f.kind)).slice(0, 2)) {
        toast(n.title, { id: n.id, description: n.body, action: n.href ? { label: "Ver", onClick: () => router.push(n.href!) } : undefined });
      }
      router.refresh();
    };
    const timer = setInterval(tick, EVERY_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router]);

  const toggle = (value: boolean) => {
    setOpen(value);
    if (value && inbox.unread) {
      void api("/notifications", { method: "POST" }).catch(() => {});
      setInbox((i) => ({ ...i, unread: 0 }));
    }
  };

  return (
    <Popover open={open} onOpenChange={toggle} align="end" className="w-[min(24rem,calc(100vw-2rem))]" trigger={
      <button type="button" aria-label={inbox.unread ? `Notificaciones: ${inbox.unread} sin leer` : "Notificaciones"} className="relative grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink dark:hover:bg-line">
        <Bell className="size-[18px]" aria-hidden />
        {inbox.unread > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-accent ring-2 ring-page" />}
      </button>
    }>
      <div className="flex items-center justify-between border-b px-4 py-3">
        <p className="text-sm font-medium">Notificaciones</p>
        <Link href="/settings#alertas" onClick={() => setOpen(false)} className="text-[13px] text-accent-ink hover:underline">Elegir alertas</Link>
      </div>
      {inbox.items.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted">Acá vas a ver cuándo termina un análisis y qué cambió en tus plataformas.</p>
      ) : (
        <ul className="max-h-[60dvh] overflow-y-auto p-1">
          {inbox.items.map((n) => {
            const content = (
              <>
                <span className="flex items-baseline justify-between gap-3"><span className={cn("text-sm", !n.readAt && "font-medium")}>{n.title}</span><span className="shrink-0 text-xs text-faint">{timeAgo(n.createdAt)}</span></span>
                {n.body && <span className="mt-0.5 line-clamp-2 text-[13px] text-muted">{n.body}</span>}
              </>
            );
            return <li key={n.id}>{n.href ? <Link href={n.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 hover:bg-sunken dark:hover:bg-line">{content}</Link> : <div className="px-3 py-2.5">{content}</div>}</li>;
          })}
        </ul>
      )}
    </Popover>
  );
}
