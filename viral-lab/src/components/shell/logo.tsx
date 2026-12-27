import { cn } from "@/lib/utils";

/** Una tira de tres fotogramas con el cabezal sobre el primero: los segundos que definen un video. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={cn("size-7", className)} aria-hidden>
      <rect x="1" y="4" width="10" height="20" rx="3" fill="var(--accent)" />
      <rect x="13" y="4" width="7" height="20" rx="2.5" fill="var(--lilac)" />
      <rect x="22" y="4" width="5" height="20" rx="2" fill="var(--line-strong)" />
      <path d="M4.6 10.6v6.8a.6.6 0 0 0 .92.5l5-3.4a.6.6 0 0 0 0-1l-5-3.4a.6.6 0 0 0-.92.5Z" fill="#fff" transform="translate(-1.2 0)" />
    </svg>
  );
}

export function Logo({ tagline }: { tagline?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark />
      <span className="leading-none">
        <span className="font-display text-[15px] font-extrabold tracking-[0.02em]">VIRAL LAB</span>
        {tagline && <span className="mt-1 block text-[11px] text-faint">Your content, optimized.</span>}
      </span>
    </span>
  );
}
