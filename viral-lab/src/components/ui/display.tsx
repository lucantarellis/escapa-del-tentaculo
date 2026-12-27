import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "neutral" | "accent" | "positive" | "warning" | "danger";
const TONES: Record<Tone, string> = {
  neutral: "bg-sunken text-muted dark:bg-line", accent: "bg-accent-soft text-accent-ink", positive: "bg-positive-soft text-positive-ink",
  warning: "bg-warning-soft text-warning-ink", danger: "bg-danger-soft text-danger-ink",
};

export function Badge({ tone = "neutral", icon: Icon, className, children, ...props }: ComponentProps<"span"> & { tone?: Tone; icon?: LucideIcon }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap", TONES[tone], className)} {...props}>{Icon && <Icon className="size-3" aria-hidden />}{children}</span>;
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-shimmer rounded-lg bg-line/70", className)} />;

export function EmptyState({ icon: Icon, title, children, action, className }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-card border border-dashed border-line-strong px-6 py-8 sm:px-8", className)}>
      <Icon className="size-5 text-accent-ink" aria-hidden />
      <div className="max-w-prose">
        <h3 className="font-semibold">{title}</h3>
        {children && <div className="mt-1 text-sm text-muted">{children}</div>}
      </div>
      {action && <div className="mt-1 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "neutral", icon: Icon, title, children, action, className }: { tone?: Tone; icon?: LucideIcon; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start gap-x-4 gap-y-2 rounded-xl px-4 py-3 text-sm", TONES[tone], className)}>
      <div className="flex min-w-0 flex-1 basis-64 items-start gap-2.5">
        {Icon && <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />}
        <div className="min-w-0">{title && <p className="font-medium">{title}</p>}{children && <div className={cn(title && "mt-0.5 opacity-90")}>{children}</div>}</div>
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, lead, actions, eyebrow }: { title: ReactNode; lead?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 max-w-2xl">
        {eyebrow && <div className="mb-2 text-[13px] text-faint">{eyebrow}</div>}
        <h1 className="text-[26px] leading-tight font-semibold sm:text-[30px]">{title}</h1>
        {lead && <p className="mt-2 text-muted">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Section({ title, aside, children, className, id }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cn("scroll-mt-24", className)}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[19px] font-semibold">{title}</h2>
        {aside && <div className="text-[13px] text-faint">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
