import {
  IconCircleCheckFilled,
  IconCircleDashed,
  IconCircleXFilled,
  IconContrastFilled,
  type Icon,
} from "@tabler/icons-react";
import type { Answer } from "@/lib/tasks/group-plan";

// Fora de um módulo "use client": o Balanço, que é página do servidor, também lê (de um módulo de cliente viria vazio).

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
