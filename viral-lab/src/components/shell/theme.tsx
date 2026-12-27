"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const OPTIONS = [{ value: "light", label: "Claro", icon: Sun }, { value: "dark", label: "Oscuro", icon: Moon }, { value: "system", label: "Sistema", icon: Monitor }];
const noop = () => () => {};

export function ThemeToggle({ compact }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  // El servidor no conoce el tema elegido: hasta hidratar no se marca ninguno.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return (
    <div role="radiogroup" aria-label="Tema" className={cn("grid grid-cols-3 gap-1 rounded-[10px] bg-sunken p-1 dark:bg-surface", compact && "w-28")}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const on = mounted && theme === value;
        return (
          <button key={value} type="button" role="radio" aria-checked={on} aria-label={label} title={compact ? label : undefined} onClick={() => setTheme(value)}
            className={cn("flex h-8 items-center justify-center gap-1.5 rounded-[7px] text-xs", on ? "bg-surface font-medium shadow-card dark:bg-line" : "text-muted hover:text-ink")}>
            <Icon className="size-3.5" aria-hidden />{!compact && label}
          </button>
        );
      })}
    </div>
  );
}
