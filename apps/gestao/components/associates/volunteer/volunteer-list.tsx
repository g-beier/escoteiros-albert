import { IconArrowRight } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { upperCaseName } from "@geas/ui/lib/text";
import {
  volunteerDue,
  volunteerPending,
  volunteerPhase,
  volunteerPhaseLabels,
  type VolunteerDue,
} from "@/lib/associates/volunteer";
import { dateBR } from "@/lib/format";
import type { Volunteer } from "@/lib/server/associates/volunteer";

const DUE_VARIANT = { late: "destructive", soon: "caution", later: "muted" } as const satisfies Record<
  VolunteerDue["tone"],
  string
>;

/** Linha de um voluntário em andamento: fase, o que falta e o prazo mais perto. */
export function VolunteerRow({ volunteer, today }: { volunteer: Volunteer; today: string }) {
  const pending = volunteerPending(volunteer).length;
  const due = volunteerDue(volunteer, today);
  return (
    <Link
      href={`/associados/voluntarios/${volunteer.id}`}
      className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted focus-visible:bg-muted"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate">{upperCaseName(volunteer.name)}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {volunteerPhaseLabels[volunteerPhase(volunteer)]} ·{" "}
          {pending ? `${pending} ${pending === 1 ? "item" : "itens"} sem marcar` : "itens marcados"}
        </span>
      </span>
      {due && (
        <Badge variant={DUE_VARIANT[due.tone]} className="shrink-0 num" title={due.label}>
          até {dateBR(due.on).slice(0, 5)}
        </Badge>
      )}
    </Link>
  );
}

/** Voluntários em andamento, para retomar. */
export function OpenVolunteers({ volunteers, today }: { volunteers: Volunteer[]; today: string }) {
  if (!volunteers.length) return null;
  return (
    <SectionCard aria-labelledby="open-volunteers-title">
      <SectionHeader title="Em andamento" titleId="open-volunteers-title">
        <SectionCount>{volunteers.length}</SectionCount>
      </SectionHeader>
      <ul className="m-0 list-none divide-y p-0">
        {volunteers.map((volunteer) => (
          <li key={volunteer.id}>
            <VolunteerRow volunteer={volunteer} today={today} />
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

/** Na ficha do adulto: a inscrição como voluntário, em andamento ou concluída. */
export function VolunteerCard({ volunteers, today }: { volunteers: Volunteer[]; today: string }) {
  if (!volunteers.length) return null;
  return (
    <SectionCard aria-labelledby="volunteer-card-title">
      <SectionHeader title="Inscrição de voluntário" titleId="volunteer-card-title">
        <Link
          href="/ajuda/pops/inscricao-de-voluntarios"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          Ver o POP 03 <IconArrowRight className="size-3.5" aria-hidden />
        </Link>
      </SectionHeader>
      <ul className="m-0 list-none divide-y p-0">
        {volunteers.map((volunteer) => (
          <li key={volunteer.id}>
            {volunteer.finishedAt ? (
              <Link
                href={`/associados/voluntarios/${volunteer.id}`}
                className="block px-4 py-2 text-sm hover:bg-muted focus-visible:bg-muted"
              >
                {volunteer.outcome === "desistencia" ? "Desistência" : "Concluída"} em{" "}
                <span className="num">{dateBR(volunteer.finishedAt.slice(0, 10))}</span>
              </Link>
            ) : (
              <VolunteerRow volunteer={volunteer} today={today} />
            )}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
