import { Skeleton } from "@/components/ui/display";

export default function Loading() {
  return (
    <div role="status" aria-label="Cargando" className="space-y-8">
      <div className="space-y-3"><Skeleton className="h-9 w-72 max-w-full" /><Skeleton className="h-5 w-96 max-w-full" /></div>
      <Skeleton className="h-64 w-full rounded-card" />
      <div className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-40 rounded-card" /><Skeleton className="h-40 rounded-card" /><Skeleton className="h-40 rounded-card" /></div>
    </div>
  );
}
