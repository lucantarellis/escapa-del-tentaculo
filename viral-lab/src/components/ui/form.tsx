"use client";

import { Check, ChevronDown } from "lucide-react";
import { Checkbox as RCheckbox, Select as RSelect, Switch as RSwitch } from "radix-ui";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const field = "w-full rounded-[10px] border border-line-strong bg-surface px-3 text-sm text-ink transition-colors placeholder:text-faint hover:border-faint focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent/40 disabled:opacity-60 aria-invalid:border-danger";

export const Input = ({ className, ...props }: ComponentProps<"input">) => <input className={cn(field, "h-10", className)} {...props} />;
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => <textarea className={cn(field, "min-h-24 resize-y py-2.5 leading-relaxed", className)} {...props} />;

export function Field({ label, hint, error, children, className, optional }: {
  label: string; hint?: ReactNode; error?: string | null; className?: string; optional?: boolean;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}) {
  const id = useId();
  const described = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-[13px] font-medium">{label}{optional && <span className="font-normal text-faint"> · opcional</span>}</label>
      {children({ id, "aria-describedby": described, ...(error && { "aria-invalid": true as const }) })}
      {error ? <p id={`${id}-error`} role="alert" className="text-[13px] text-danger-ink">{error}</p> : hint && <p id={`${id}-hint`} className="text-[13px] text-faint">{hint}</p>}
    </div>
  );
}

export interface Option<T extends string = string> { value: T; label: string; hint?: string }
export const optionsOf = <T extends string>(labels: Record<T, string | { label: string }>): Option<T>[] =>
  (Object.entries(labels) as [T, string | { label: string }][]).map(([value, v]) => ({ value, label: typeof v === "string" ? v : v.label }));

/** Radix no admite valores vacíos: `ANY` representa "sin filtro". */
const ANY = "__any";

export function Select<T extends string>({ value, onChange, options, placeholder = "Elegí una opción", any, className, size = "md", ...aria }: {
  value: T | ""; onChange: (value: T | "") => void; options: Option<T>[]; placeholder?: string; any?: string; className?: string; size?: "sm" | "md";
  id?: string; "aria-label"?: string; "aria-describedby"?: string; "aria-invalid"?: true;
}) {
  return (
    <RSelect.Root value={value || (any ? ANY : "")} onValueChange={(v) => onChange(v === ANY ? "" : (v as T))}>
      <RSelect.Trigger className={cn(field, "flex items-center justify-between gap-2 text-left data-placeholder:text-faint", size === "sm" ? "h-9 text-[13px]" : "h-10", className)} {...aria}>
        <span className="truncate"><RSelect.Value placeholder={placeholder} /></span>
        <RSelect.Icon><ChevronDown className="size-4 text-faint" /></RSelect.Icon>
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content position="popper" sideOffset={6} className="z-50 max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl border bg-surface shadow-pop">
          <RSelect.Viewport className="p-1">
            {any && <Item value={ANY}>{any}</Item>}
            {options.map((o) => <Item key={o.value} value={o.value} hint={o.hint}>{o.label}</Item>)}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  );
}

function Item({ value, children, hint }: { value: string; children: ReactNode; hint?: string }) {
  return (
    <RSelect.Item value={value} className="relative flex cursor-pointer flex-col rounded-lg py-2 pr-8 pl-3 text-sm outline-none select-none data-highlighted:bg-accent-soft">
      <RSelect.ItemText>{children}</RSelect.ItemText>
      {hint && <span className="text-xs text-faint">{hint}</span>}
      <RSelect.ItemIndicator className="absolute top-2.5 right-2.5 text-accent-ink"><Check className="size-4" /></RSelect.ItemIndicator>
    </RSelect.Item>
  );
}

export function Switch({ checked, onChange, disabled, ...aria }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; id?: string; "aria-label"?: string }) {
  return (
    <RSwitch.Root checked={checked} onCheckedChange={onChange} disabled={disabled} {...aria}
      className="relative h-[22px] w-10 shrink-0 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-accent disabled:opacity-50">
      <RSwitch.Thumb className="block size-[18px] translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5" />
    </RSwitch.Root>
  );
}

export function CheckRow({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3 py-2">
      <RCheckbox.Root id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)}
        className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-[5px] border border-line-strong bg-surface transition-colors data-[state=checked]:border-accent data-[state=checked]:bg-accent">
        <RCheckbox.Indicator><Check className="size-3.5 text-white" strokeWidth={3} /></RCheckbox.Indicator>
      </RCheckbox.Root>
      <label htmlFor={id} className="text-sm">{label}{hint && <span className="mt-0.5 block text-[13px] text-faint">{hint}</span>}</label>
    </div>
  );
}

/** Botones de selección: una opción (radio) o varias (toggle). */
export function Chips<T extends string>({ options, value, onChange, multiple, label }: {
  options: Option<T>[]; label: string; value: T[]; onChange: (value: T[]) => void; multiple?: boolean;
}) {
  return (
    <div role={multiple ? "group" : "radiogroup"} aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" role={multiple ? undefined : "radio"} aria-checked={multiple ? undefined : on} aria-pressed={multiple ? on : undefined}
            onClick={() => onChange(multiple ? (on ? value.filter((v) => v !== o.value) : [...value, o.value]) : [o.value])}
            className={cn("rounded-full border px-3.5 py-1.5 text-[13px] transition-colors", on ? "border-accent bg-accent-soft font-medium text-accent-ink" : "border-line-strong bg-surface text-muted hover:border-faint hover:text-ink")}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
