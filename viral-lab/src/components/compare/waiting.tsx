"use client";

import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { usePoll } from "@/lib/use-poll";

/** Refresca la página cuando la comparación deja de esperar. */
export function WaitForComparison({ id }: { id: string }) {
  const router = useRouter();
  usePoll(async () => {
    const { status } = await api<{ status: string }>(`/comparisons/${id}`);
    router.refresh();
    return status === "waiting";
  }, 3000, true);
  return null;
}
