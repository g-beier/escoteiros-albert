"use client";

import { Statement } from "@/components/tasks/group-plan/statement";
import { ANSWER_LOOK } from "@/components/tasks/group-plan/answer-look";
import { cn } from "@geas/ui/lib/utils";
import { answerLabel, goalYear, indicatorLabel, type TaskMotive } from "@/lib/tasks/group-plan";

const LABEL = "m-0 mb-0.5 text-xs font-semibold text-muted-foreground";

/**
 * Os indicadores que deram origem à ação, embaixo do acompanhamento dela, sem nada para abrir: a pergunta ao lado do
 * diagnóstico e, embaixo, as metas na largura toda (são os textos longos; em coluna estreita, o resto ficava vazio).
 */
export function TaskMotives({ motives, year }: { motives: TaskMotive[]; year: number }) {
  if (!motives.length) return null;
  return (
    <section aria-label="Indicadores do Plano de Grupo" className="@container text-sm">
      <h3 className="m-0 mb-2 text-sm font-semibold">
        {motives.length === 1 ? "Indicador" : "Indicadores"} do Plano de Grupo
      </h3>
      <ul className="m-0 list-none divide-y overflow-hidden surface p-0">
        {motives.map(({ code, merged, text, plan }) => {
          const { icon: AnswerIcon, text: tone } = ANSWER_LOOK[plan?.answer ?? "vazia"];
          return (
            <li key={code} className="grid gap-x-8 gap-y-3 p-3 @2xl:grid-cols-2" data-copy>
              <div className="min-w-0">
                <h4 className={cn(LABEL, "num")}>{indicatorLabel(code, merged)}</h4>
                <p className="m-0 font-medium">{text}</p>
                {plan && !plan.goals.length && <p className="m-0 mt-2 text-muted-foreground">Nenhuma meta.</p>}
              </div>
              {plan ? (
                <>
                  <div className="min-w-0">
                    <h4 className={LABEL}>Diagnóstico</h4>
                    <p className={cn("m-0 flex items-center gap-1 font-semibold", tone)}>
                      <AnswerIcon className="size-4 shrink-0" aria-hidden />
                      {answerLabel(plan.answer)}
                    </p>
                    {plan.situation && <p className="m-0 mt-0.5 whitespace-pre-line">{plan.situation}</p>}
                  </div>
                  {plan.goals.length > 0 && <Goals goals={plan.goals} year={goalYear(year)} />}
                </>
              ) : (
                <p className="m-0 text-muted-foreground @2xl:pt-5">Fora do Plano de Grupo de {year}.</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Goals({ goals, year }: { goals: NonNullable<TaskMotive["plan"]>["goals"]; year: number }) {
  return (
    <div className="min-w-0 @2xl:col-span-2">
      <h4 className={LABEL}>
        {goals.length === 1 ? "Meta" : "Metas"} para {year}
      </h4>
      <ul className={cn("m-0 list-none gap-x-8 p-0", goals.length > 1 && "@2xl:columns-2")}>
        {goals.map((goal) => (
          <li key={goal.id} className="mb-2 break-inside-avoid last:mb-0">
            <Statement text={goal.statement} />
          </li>
        ))}
      </ul>
    </div>
  );
}
