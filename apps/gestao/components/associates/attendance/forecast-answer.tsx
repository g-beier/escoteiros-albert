"use client";

import type { ComponentProps } from "react";
import { MarkButtons } from "./mark-buttons";
import { MarkNote } from "./mark-note";
import { ADULT_MARKS } from "@/lib/associates/attendance";
import type { ForecastMark } from "@/lib/server/associates/attendance-forecast";

export const FORECAST_LABELS: Record<ForecastMark, string> = {
  sim: "Vai participar",
  nao: "Não vai participar",
  na: "Não se aplica",
};

/**
 * SIM | NÃO | – de um clique. Clicar na resposta marcada limpa, menos quando ela está para revisar: aí confirma (a data
 * mudou e a resposta continua valendo).
 */
export function ForecastButtons({
  mark,
  review = false,
  onMark,
  ...props
}: Omit<ComponentProps<typeof MarkButtons<ForecastMark>>, "marks" | "titles"> & { review?: boolean }) {
  return (
    <MarkButtons
      marks={ADULT_MARKS}
      titles={FORECAST_LABELS}
      mark={mark}
      onMark={(next) => onMark(next ?? (review ? mark : null))}
      {...props}
    />
  );
}

/** Resposta da previsão com observação. */
export function ForecastAnswer({
  own,
  review = false,
  ...props
}: Omit<
  ComponentProps<typeof MarkNote<ForecastMark>>,
  "question" | "marks" | "titles" | "notice" | "submitLabel" | "placeholder"
> & {
  /** É a resposta de quem está usando a tela (muda só a pergunta). */
  own: boolean;
  review?: boolean;
}) {
  return (
    <MarkNote
      {...props}
      question={own ? "Você vai participar?" : "Vai participar?"}
      marks={ADULT_MARKS}
      titles={FORECAST_LABELS}
      placeholder="Ex.: chego mais tarde"
      submitLabel={review ? "Confirmar" : "Salvar"}
      notice={
        review && (
          <p className="m-0 rounded-md bg-caution-soft px-2.5 py-2 text-caution">
            <strong>Para revisar.</strong> A data mudou. Confirme ou altere a resposta.
          </p>
        )
      }
    />
  );
}
