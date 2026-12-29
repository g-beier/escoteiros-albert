"use client";

import dynamic from "next/dynamic";

/** O grafo depende do tamanho da tela e da d3: é montado só no navegador. */
export const AdvisorGraphView = dynamic(() => import("./advisor-graph").then((module) => module.AdvisorGraph), {
  ssr: false,
  loading: () => (
    <p role="status" className="m-0 grid h-[60vh] min-h-108 place-items-center text-sm text-muted-foreground">
      Carregando a rede…
    </p>
  ),
});
