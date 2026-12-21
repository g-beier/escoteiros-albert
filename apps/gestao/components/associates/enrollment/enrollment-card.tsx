"use client";

import { useActionState } from "react";
import { IconArrowRight, IconChevronRight } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { startEffectuation } from "@/app/(associados)/associados/inscricao/actions";
import {
  enrollmentFlowLabels,
  type EnrollmentFlow,
  type EnrollmentModality,
  type EnrollmentOutcome,
} from "@/lib/associates/enrollment";
import { dateBR } from "@/lib/format";

export type EnrollmentSummary = {
  id: string;
  flow: EnrollmentFlow;
  modality: EnrollmentModality;
  finishedAt: string | null;
  outcome: EnrollmentOutcome | null;
};

export function EnrollmentCard({
  associateId,
  inProgress,
  awaitingConfirmation,
  provisionalDueOn,
  canStart,
}: {
  associateId: string;
  inProgress: { id: string; flow: EnrollmentFlow; next: string | null }[];
  awaitingConfirmation: boolean;
  provisionalDueOn: string | null;
  canStart: boolean;
}) {
  const [state, action, starting] = useActionState(startEffectuation, {} as ActionResult);
  useActionToast(state);

  return (
    <SectionCard id="inscricao" className="scroll-mt-4" aria-labelledby="enrollment-card-title">
      <SectionHeader titleId="enrollment-card-title" title="Inscrição e registro">
        <Link
          href="/ajuda/pops/inscricao-de-jovens"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          Ver o POP 01 <IconArrowRight className="size-3.5" aria-hidden />
        </Link>
      </SectionHeader>
      <ul className="m-0 list-none divide-y p-0">
        {inProgress.map((enrollment) => (
          <li key={enrollment.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1 basis-48 text-sm">
              <p className="m-0 font-semibold">{enrollmentFlowLabels[enrollment.flow]} em andamento</p>
              <p className="m-0 text-muted-foreground">
                {enrollment.next ? `Próximo item: ${enrollment.next}` : "Tudo marcado. Falta concluir."}
              </p>
            </div>
            <Link
              href={`/associados/inscricao/${enrollment.id}`}
              className={buttonVariants({ size: "sm", className: "min-h-11 sm:min-h-9" })}
            >
              Retomar
            </Link>
          </li>
        ))}
        {awaitingConfirmation && (
          <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1 basis-48 text-sm">
              <p className="m-0 font-semibold">
                Registro provisório
                {provisionalDueOn && (
                  <>
                    {" "}
                    até <span className="num">{dateBR(provisionalDueOn)}</span>
                  </>
                )}
              </p>
              <p className="m-0 text-muted-foreground">Aguardando confirmação da continuidade.</p>
            </div>
            {canStart && (
              <form action={action}>
                <input type="hidden" name="associateId" value={associateId} />
                <Button type="submit" size="sm" className="min-h-11 sm:min-h-9" disabled={starting}>
                  {starting ? "Abrindo…" : "Iniciar registro definitivo"}
                </Button>
              </form>
            )}
          </li>
        )}
      </ul>
    </SectionCard>
  );
}

export function EnrollmentHistory({ enrollments }: { enrollments: EnrollmentSummary[] }) {
  if (!enrollments.length) return null;

  return (
    <details id="historico-inscricoes" className="group scroll-mt-4 surface">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold hover:bg-muted [&::-webkit-details-marker]:hidden">
        <IconChevronRight
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none"
          aria-hidden
        />
        Histórico de inscrições
      </summary>
      <ul className="m-0 list-none divide-y border-t p-0">
        {enrollments.map((enrollment) => {
          const label =
            enrollment.flow === "efetivacao"
              ? "Registro definitivo"
              : enrollment.modality === "definitivo"
                ? "Inscrição definitiva direta"
                : "Inscrição provisória";
          return (
            <li key={enrollment.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
              <div className="min-w-0 text-sm">
                <p className="m-0 font-medium">{label}</p>
                <p className="m-0 text-xs text-muted-foreground">
                  {enrollment.outcome === "desistencia" ? "Desistência" : "Conclusão"}
                  {enrollment.finishedAt && (
                    <>
                      {" "}
                      em <span className="num">{dateBR(enrollment.finishedAt.slice(0, 10))}</span>
                    </>
                  )}
                </p>
              </div>
              <Link
                href={`/associados/inscricao/${enrollment.id}`}
                className={buttonVariants({ variant: "ghost", size: "sm", className: "min-h-11 sm:min-h-9" })}
              >
                Detalhes<span className="sr-only"> de {label.toLowerCase()}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
