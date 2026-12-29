"use client";

import dynamic from "next/dynamic";

/** O grafo depende do tamanho da tela e da d3: é montado só no navegador. */
export const AdvisorGraphView = dynamic(() => import("./advisor-graph").then((module) => module.AdvisorGraph), {
  ssr: false,
  loading: () => <div className="h-[60vh] min-h-108" />,
});
