"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Input, Select, type Option } from "./form";

export interface FilterDef { key: string; label: string; options: Option[]; any?: string; fallback?: string }

/** Los filtros viven en la URL: se pueden compartir, recargar y volver atrás. */
export function UrlFilters({ filters, search }: { filters: FilterDef[]; search?: string }) {
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    start(() => router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  const active = [...filters.map((f) => f.key), "q"].some((k) => params.get(k));

  return (
    <div className={cn("mb-7 flex flex-wrap items-center gap-2 transition-opacity", pending && "opacity-60")} role="search" aria-busy={pending}>
      {search && (
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-faint" aria-hidden />
          <Input type="search" aria-label={search} placeholder={search} value={q} className="h-9 pl-9 text-[13px]"
            onChange={(e) => { const v = e.target.value; setQ(v); clearTimeout(timer.current); timer.current = setTimeout(() => update("q", v.trim()), 350); }} />
        </div>
      )}
      {filters.map((f) => (
        <Select key={f.key} size="sm" aria-label={f.label} className="w-auto max-w-56 min-w-36 max-sm:flex-1" any={f.any} options={f.options}
          value={params.get(f.key) ?? f.fallback ?? ""} onChange={(v) => update(f.key, v === f.fallback ? "" : v)} />
      ))}
      {active && <Button variant="ghost" size="sm" onClick={() => { setQ(""); start(() => router.replace(path, { scroll: false })); }}><X />Limpiar</Button>}
    </div>
  );
}
