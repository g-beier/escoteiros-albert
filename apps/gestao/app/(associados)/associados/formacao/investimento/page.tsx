import { redirect } from "next/navigation";
import { PageBody } from "@geas/ui";
import { EmptyState } from "@geas/ui/components/empty-state";
import { SectionCard } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/associates/app-header";
import { InvestmentTable } from "@/components/associates/training/investment-table";
import { TrainingHeader } from "@/components/associates/training/training-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayISO } from "@/lib/associates/model";
import { fundingCheck, investment, trainingYearOf, type FundingCheck } from "@/lib/associates/training";
import * as training from "@/lib/server/associates/training";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Formação: investimento" };

/** Formação › Investimento: custeio previsto por curso, com a frequência do ano anterior ao lado de cada um. */
export default async function TrainingInvestmentPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("formacao:ver")) redirect("/associados");
  const { db, groupId } = member;
  const today = todayISO();
  const year = trainingYearOf(search.ano, today);
  const [courses, presence] = await Promise.all([
    training.courses(db, groupId, year),
    training.adultPresence(db, groupId, year - 1),
  ]);
  const data = investment(courses);
  const checks: Record<string, FundingCheck> = {};
  for (const course of courses)
    for (const person of course.people)
      checks[person.associateId] = fundingCheck(presence.percents.get(person.associateId) ?? null, presence.threshold);

  return (
    <div className="shell">
      <AppHeader current="/associados/formacao/investimento" member={member} />
      <PageBody>
        <TrainingHeader
          current="investimento"
          member={member}
          year={year}
          today={today}
          search={search}
          description={
            presence.threshold === null
              ? `Ao lado de cada nome, a frequência em ${year - 1}. Defina o percentual de referência em Configurações › Frequência.`
              : `Ao lado de cada nome, a frequência em ${year - 1}. Referência para custeio: ${presence.threshold}% (Configurações › Frequência).`
          }
        />
        <SectionCard aria-label={`Investimento em ${year}`}>
          {data.courses.length ? (
            <InvestmentTable data={data} checks={checks} year={year} canEdit={member.can("formacao:editar")} />
          ) : (
            <EmptyState
              art="start"
              title={`Nenhum curso em ${year}.`}
              description="O investimento é calculado dos cursos do ano: o valor de cada um e quem o grupo vai custear."
            />
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}
