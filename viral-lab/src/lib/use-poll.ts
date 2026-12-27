"use client";

import { useEffect, useRef } from "react";

/** Consulta periódica que se pausa con la pestaña oculta y tolera cortes de red. `tick` devuelve `false` para terminar. */
export function usePoll(tick: () => Promise<boolean>, everyMs: number, active: boolean) {
  const latest = useRef(tick);
  useEffect(() => { latest.current = tick; });
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>, stopped = false;
    const loop = async () => {
      const go = document.hidden || (await latest.current().catch(() => true));
      if (!stopped && go) timer = setTimeout(loop, everyMs);
    };
    timer = setTimeout(loop, everyMs);
    return () => { stopped = true; clearTimeout(timer); };
  }, [active, everyMs]);
}
