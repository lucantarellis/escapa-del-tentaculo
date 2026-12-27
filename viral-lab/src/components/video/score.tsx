import { SCORE_LEVELS, scoreLevel } from "@/lib/domain";
import { cn } from "@/lib/utils";

/** El score vive en una escala con sus niveles y su rango: el número solo sugeriría una precisión que no tiene. */
export function ScoreScale({ score, low, high }: { score: number; low: number; high: number }) {
  return (
    <div className="pt-1" role="img" aria-label={`Score ${score} de 100, nivel ${scoreLevel(score)}, con un rango estimado de ${low} a ${high}`}>
      <div className="relative h-2.5 rounded-full bg-sunken dark:bg-line">
        <span className="absolute inset-y-0 rounded-full bg-lilac/70 dark:bg-lilac/40" style={{ left: `${low}%`, width: `${Math.max(1, high - low)}%` }} />
        <span className="absolute top-1/2 h-5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-surface" style={{ left: `${score}%` }} />
        {SCORE_LEVELS.slice(1).map((l) => <span key={l.from} className="absolute inset-y-0 w-px bg-surface" style={{ left: `${l.from}%` }} />)}
      </div>
      <div className="relative mt-2 h-4 text-[11px] text-faint" aria-hidden>
        {SCORE_LEVELS.map((l, i) => {
          const to = SCORE_LEVELS[i + 1]?.from ?? 100;
          const on = score >= l.from && score < (i === SCORE_LEVELS.length - 1 ? 101 : to);
          return <span key={l.from} className={cn("absolute truncate text-center", on ? "font-medium text-ink" : "max-sm:hidden")} style={{ left: `${l.from}%`, width: on && to - l.from < 20 ? undefined : `${to - l.from}%` }}>{l.label}</span>;
        })}
      </div>
    </div>
  );
}

export const barTone = (score: number) => (score >= 75 ? "bg-v-strong" : score >= 60 ? "bg-v-good" : score >= 40 ? "bg-v-weak" : "bg-v-critical");

export function ScoreBar({ score, className }: { score: number | null; className?: string }) {
  return (
    <span className={cn("block h-1.5 w-full overflow-hidden rounded-full bg-sunken dark:bg-line", className)} aria-hidden>
      {score !== null && <span className={cn("block h-full rounded-full", barTone(score))} style={{ width: `${score}%` }} />}
    </span>
  );
}
