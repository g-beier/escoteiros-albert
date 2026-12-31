import { IconCheck, IconMinus } from "@tabler/icons-react";
import { upperCaseName } from "@geas/ui/lib/text";
import { cn } from "@geas/ui/lib/utils";
import { markText } from "@/lib/associates/enrollment";
import {
  volunteerOriginLabels,
  volunteerPhase,
  volunteerPhaseLabels,
  volunteerSteps,
} from "@/lib/associates/volunteer";
import { dateBR } from "@/lib/format";
import type { Volunteer } from "@/lib/server/associates/volunteer";

/** Só leitura: a inscrição concluída, ou em andamento para quem não conduz. */
export function VolunteerRecord({ volunteer }: { volunteer: Volunteer }) {
  const facts: [string, string | null][] = [
    ["Situação", volunteerOriginLabels[volunteer.origin]],
    ["Entrevista", dateBR(volunteer.interviewOn)],
    ["No cadastro desde", volunteer.enrolledOn && dateBR(volunteer.enrolledOn)],
    ["Decisão de ingresso", volunteer.boardApprovedOn && dateBR(volunteer.boardApprovedOn)],
    [
      "Experiência",
      volunteer.trialStart && volunteer.trialEnd
        ? `${dateBR(volunteer.trialStart)} a ${dateBR(volunteer.trialEnd)}`
        : null,
    ],
    ["Quem acompanha (APF)", volunteer.supervisor && upperCaseName(volunteer.supervisor)],
  ];
  return (
    <div className="grid gap-4">
      <p className="m-0 text-sm text-muted-foreground">
        <strong className="text-foreground">{upperCaseName(volunteer.name)}</strong> ·{" "}
        {volunteer.finishedAt
          ? `${volunteer.outcome === "desistencia" ? "desistência" : "concluída"} em ${dateBR(volunteer.finishedAt.slice(0, 10))}`
          : volunteerPhaseLabels[volunteerPhase(volunteer)].toLowerCase()}
      </p>
      <dl className="m-0 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
        {facts.map(
          ([label, value]) =>
            value && (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="m-0 num">{value}</dd>
              </div>
            ),
        )}
      </dl>
      {volunteerSteps(volunteer.origin)
        .filter((step) => step.checks.length)
        .map((step) => (
          <section key={step.id} aria-labelledby={`record-${step.id}`} className="grid gap-2">
            <h2 id={`record-${step.id}`} className="m-0 text-sm font-semibold">
              {step.title}
            </h2>
            <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2 xl:grid-cols-3">
              {step.checks.map((check) => {
                const mark = volunteer.marks[check.key];
                const Icon = mark ? IconCheck : IconMinus;
                return (
                  <li key={check.key} className="flex min-w-0 items-start gap-2 surface px-3 py-2 text-sm">
                    <Icon
                      className={cn("mt-0.5 size-4 shrink-0", mark ? "text-success" : "text-muted-foreground")}
                      aria-hidden
                    />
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
