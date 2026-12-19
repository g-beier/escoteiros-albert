import { IconCheck, IconMinus } from "@tabler/icons-react";
import { upperCaseName } from "@geas/ui/lib/text";
import { cn } from "@geas/ui/lib/utils";
import {
  enrollmentContext,
  enrollmentFlowLabels,
  enrollmentOriginLabels,
  enrollmentSteps,
  markText,
} from "@/lib/associates/enrollment";
import { dateBR } from "@/lib/format";
import type { Enrollment } from "@/lib/server/associates/enrollment";
import type { EnrollmentPerson } from "./enrollment-progress";

/** Registro de uma inscrição concluída (ou de alguém desligado): cada passo com o que foi assinalado, por quem e quando. */
export function EnrollmentRecord({
  enrollment,
  person,
  today,
}: {
  enrollment: Enrollment;
  person: EnrollmentPerson;
  today: string;
}) {
  const ctx = enrollmentContext(enrollment, person, today);
  const steps = enrollmentSteps(ctx).filter((s) => s.checks.length);
  const outcome = enrollment.outcome === "desistencia" ? "desistência" : "concluída";
  return (
    <div className="grid gap-4">
      <p className="m-0 text-sm text-muted-foreground">
        {enrollmentFlowLabels[enrollment.flow]} de{" "}
        <strong className="text-foreground">{upperCaseName(person.name)}</strong> ·{" "}
        {enrollmentOriginLabels[enrollment.origin].toLowerCase()} · aberta em{" "}
        {dateBR(enrollment.startedAt.slice(0, 10))}
        {enrollment.finishedAt ? ` · ${outcome} em ${dateBR(enrollment.finishedAt.slice(0, 10))}` : " · em andamento"}
      </p>
      {(enrollment.medicalDueOn || enrollment.welcomeOn || enrollment.boardApprovedOn || enrollment.note) && (
        <dl className="m-0 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
          {enrollment.medicalDueOn && (
            <>
              <dt className="text-muted-foreground">Ficha médica até</dt>
              <dd className="m-0 num">{dateBR(enrollment.medicalDueOn)}</dd>
            </>
          )}
          {enrollment.welcomeOn && (
            <>
              <dt className="text-muted-foreground">Acolhida</dt>
              <dd className="m-0 num">{dateBR(enrollment.welcomeOn)}</dd>
            </>
          )}
          {enrollment.boardApprovedOn && (
            <>
              <dt className="text-muted-foreground">Aprovação da Diretoria</dt>
              <dd className="m-0 num">{dateBR(enrollment.boardApprovedOn)}</dd>
            </>
          )}
          {enrollment.note && (
            <>
              <dt className="text-muted-foreground">Observação</dt>
              <dd className="m-0">{enrollment.note}</dd>
            </>
          )}
        </dl>
      )}
      {steps.map((step) => (
        <section key={step.id} aria-labelledby={`record-${step.id}`} className="grid gap-2">
          <h2 id={`record-${step.id}`} className="m-0 text-sm font-semibold">
            {step.title}
          </h2>
          <ul
            role="list"
            className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,var(--container-2xs)),1fr))] gap-2 p-0"
          >
            {step.checks.map((check) => {
              const mark = enrollment.marks[check.key];
              return (
                <li
                  key={check.key}
                  className="flex min-w-0 items-start gap-2 rounded-md border bg-card px-3 py-2 text-sm"
                >
                  {mark ? (
                    <IconCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  ) : (
                    <IconMinus className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  <span className="grid min-w-0 gap-0.5 wrap-anywhere">
                    <span className="sr-only">{mark ? "Feito" : "Não marcado"}</span>
                    <span className={cn(!mark && "text-muted-foreground")}>{check.label}</span>
                    {mark && (
                      <span className="text-xs text-muted-foreground">
                        {markText(mark)}
                        {mark.note ? ` · ${mark.note}` : ""}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
