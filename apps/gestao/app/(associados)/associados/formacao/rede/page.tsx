import { redirect } from "next/navigation";
import { PageBody } from "@geas/ui";
import { EmptyState } from "@geas/ui/components/empty-state";
import { SectionCard } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/associates/app-header";
import { AddAdultButton } from "@/components/associates/training/adult-dialog";
import { AdultFilters } from "@/components/associates/training/adult-filters";
import { AdvisorGraphView } from "@/components/associates/training/advisor-graph-view";
import { TrainingHeader } from "@/components/associates/training/training-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayISO } from "@/lib/associates/model";
import { filterAdults, type AdultSearch } from "@/lib/associates/training-filter";
import * as training from "@/lib/server/associates/training";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Formação: rede de APFs" };

/** Formação › Rede de APFs: quem assessora quem, em grafo. Os filtros são os de Adultos e destacam em vez de esconder. */
export default async function TrainingNetworkPage({ searchParams }: { searchParams: Promise<AdultSearch> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("formacao:ver")) redirect("/associados");
  const { db, groupId } = member;
  const today = todayISO();
  const [all, courses] = await Promise.all([training.adults(db, groupId, today), training.courses(db, groupId)]);
  const canEdit = member.can("formacao:editar");
  const result = filterAdults(all, search);
  const filtered = Boolean(search.q || search.linha || search.apf);

  return (
    <div className="shell">
      <AppHeader current="/associados/formacao/rede" member={member} />
      <PageBody>
        <TrainingHeader
          current="rede"
          member={member}
          actions={canEdit && <AddAdultButton adults={all} courses={courses} today={today} />}
        >
          <AdultFilters path="/associados/formacao/rede" search={search} byLine={false} result={result} />
        </TrainingHeader>
        <SectionCard aria-label="Rede de APFs">
          {result.total ? (
            <AdvisorGraphView
              adults={all}
              matches={filtered ? result.shown.flatMap((g) => g.adults.map(({ adult }) => adult.id)) : null}
              courses={courses}
              today={today}
              canEdit={canEdit}
            />
          ) : (
            <EmptyState
              art="start"
              title="Nenhum adulto no plano."
              description="Entram aqui os adultos ativos com função de escotista ou dirigente."
            />
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}
