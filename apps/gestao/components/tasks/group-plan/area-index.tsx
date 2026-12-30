"use client";

import { useEffect, useState } from "react";
import {
  IconCircleCheckFilled,
  IconCircleDashed,
  IconContrastFilled,
  IconHeartHandshake,
  IconSitemap,
  IconTent,
  IconTrendingUp,
  IconUsersGroup,
  IconCircleXFilled,
  IconCoins,
  type Icon,
} from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";
import { CodeLabel } from "@/components/tasks/group-plan/code-label";
import { answerLabel, type Answer, type IndicatorArea, type PlanIndicator } from "@/lib/tasks/group-plan";

/** A área se reconhece pelo ícone, pelo nome e pelo lugar; cor fica só para a resposta. */
export const AREA_ICON: Record<IndicatorArea, Icon> = {
  Valores: IconHeartHandshake,
  "Programa de Jovens": IconTent,
  "Recursos Humanos": IconUsersGroup,
  Gestão: IconSitemap,
  Finanças: IconCoins,
  Crescimento: IconTrendingUp,
};

/** Aparência de cada resposta, no cartão e no índice: fundo claro e o tom escuro só no texto, como nas badges. */
export const ANSWER_LOOK: Record<Answer | "vazia", { icon: Icon; panel: string; text: string }> = {
  sim: {
    icon: IconCircleCheckFilled,
    panel: "bg-success-soft",
    text: "text-success",
  },
  parcial: {
    icon: IconContrastFilled,
    panel: "bg-caution-soft",
    text: "text-caution",
  },
  nao: {
    icon: IconCircleXFilled,
    panel: "bg-destructive-soft",
    text: "text-destructive",
  },
  vazia: {
    icon: IconCircleDashed,
    panel: "bg-muted",
    text: "text-muted-foreground",
  },
};

/** Código do cartão que passa pela linha a 20% do alto da janela; entre dois cartões, fica o último. */
function useCurrentCode(codes: readonly string[]) {
  const [current, setCurrent] = useState<string | null>(null);
  const key = codes.join(" ");
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const entered = entries.find((entry) => entry.isIntersecting);
        if (entered) setCurrent(entered.target.id.replace("indicador-", ""));
      },
      { rootMargin: "-20% 0px -79% 0px" },
    );
    for (const code of key.split(" ")) {
      const card = document.getElementById(`indicador-${code}`);
      if (card) observer.observe(card);
    }
    return () => observer.disconnect();
  }, [key]);
  return current;
}

/** Índice de uma área: cada indicador na cor da resposta, com a palavra; o que está na tela ganha o contorno. */
export function AreaIndex({ items, all }: { items: readonly PlanIndicator[]; all: readonly string[] }) {
  const current = useCurrentCode(all);
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0 text-sm lg:grid">
      {items.map((item) => {
        const { icon: AnswerIcon, panel, text } = ANSWER_LOOK[item.answer ?? "vazia"];
        const active = item.code === current;
        return (
          <li key={item.code}>
            <a
              href={`#indicador-${item.code}`}
              aria-current={active ? "location" : undefined}
              className={cn(
                "touch-target flex items-center gap-2 rounded-md border px-2.5 py-1.5 leading-tight no-underline transition-colors",
                text,
                item.answer || active ? panel : "border-dashed",
                active ? "border-current" : item.answer ? "border-transparent" : "border-input",
                !active && "hover:border-current/40",
              )}
            >
              <AnswerIcon size={18} aria-hidden className="shrink-0" />
              <span className="font-semibold text-foreground">
                <CodeLabel code={item.code} merged={item.merged} />
              </span>
              <span className="ml-auto text-xs font-semibold whitespace-nowrap max-lg:sr-only">
                {answerLabel(item.answer)}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
