"use client";

import { useRef, type ComponentProps } from "react";
import { useFitHeight } from "@/components/shell/use-fit-height";

/** Caixa que rola por dentro com a altura que sobra na janela (`useFitHeight`): a página não rola junto. */
export function FitHeightBox({ min, ...props }: ComponentProps<"div"> & { min?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useFitHeight(ref, min);
  return <div ref={ref} {...props} />;
}
