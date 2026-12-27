"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function Tabs({ items, label, keep = [] }: { items: { href: string; label: string }[]; label: string; keep?: string[] }) {
  const path = usePathname();
  const params = useSearchParams();
  const active = useRef<HTMLAnchorElement>(null);
  const kept = new URLSearchParams(keep.flatMap((k) => (params.get(k) ? [[k, params.get(k)!]] : [])));
  useEffect(() => { active.current?.scrollIntoView({ block: "nearest", inline: "center" }); }, [path]);
  return (
    <nav aria-label={label} className="no-scrollbar fade-x -mx-4 mb-8 flex overflow-x-auto border-b px-4 sm:-mx-8 sm:px-8">
      {items.map((i) => {
        const on = path === i.href;
        return <Link key={i.href} ref={on ? active : undefined} href={`${i.href}${kept.size ? `?${kept}` : ""}`} aria-current={on ? "page" : undefined} className={cn("-mb-px shrink-0 border-b-2 px-2.5 py-3 text-sm whitespace-nowrap", on ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink")}>{i.label}</Link>;
      })}
    </nav>
  );
}
