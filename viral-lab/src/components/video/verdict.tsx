import { CircleAlert, CircleCheck, CircleDot, Sparkle, TriangleAlert, type LucideIcon } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/display";
import { PRIORITIES, SEGMENT_VERDICTS, type Priority, type SegmentVerdict } from "@/lib/domain";

export const VERDICT_UI: Record<SegmentVerdict, { icon: LucideIcon; tone: Tone; band: string }> = {
  strong: { icon: Sparkle, tone: "positive", band: "bg-v-strong" },
  good: { icon: CircleCheck, tone: "positive", band: "bg-v-good" },
  neutral: { icon: CircleDot, tone: "neutral", band: "bg-v-neutral" },
  weak: { icon: TriangleAlert, tone: "warning", band: "bg-v-weak" },
  critical: { icon: CircleAlert, tone: "danger", band: "bg-v-critical" },
};
export const bandOf = (v: SegmentVerdict | null) => (v ? VERDICT_UI[v].band : "bg-line-strong");

export function VerdictBadge({ verdict }: { verdict: SegmentVerdict | null }) {
  if (!verdict) return <Badge>Sin evaluar</Badge>;
  return <Badge tone={VERDICT_UI[verdict].tone} icon={VERDICT_UI[verdict].icon}>{SEGMENT_VERDICTS[verdict].label}</Badge>;
}

const PRIORITY_TONE: Record<Priority, Tone> = { high: "danger", medium: "warning", low: "neutral", none: "neutral" };
export const PriorityBadge = ({ priority }: { priority: Priority }) => (priority === "none" ? null : <Badge tone={PRIORITY_TONE[priority]}>Prioridad {PRIORITIES[priority].toLowerCase()}</Badge>);

/** Lectura mínima de un video entero: cada tramo ocupa lo que dura. */
export function VerdictStrip({ segments, className = "h-1.5" }: { segments: { start: number; end: number; verdict: SegmentVerdict | null }[]; className?: string }) {
  if (!segments.length) return null;
  const count = (v: SegmentVerdict[]) => segments.filter((s) => s.verdict && v.includes(s.verdict)).length;
  const label = segments.some((s) => s.verdict) ? `${segments.length} intervalos: ${count(["strong", "good"])} funcionan, ${count(["weak", "critical"])} pierden fuerza` : `${segments.length} intervalos sin evaluar`;
  return (
    <div role="img" aria-label={label} className={`flex gap-px overflow-hidden rounded-full ${className}`}>
      {segments.map((s) => <span key={s.start} className={bandOf(s.verdict)} style={{ flex: `${Math.max(0.1, s.end - s.start)} 0 0` }} />)}
    </div>
  );
}
