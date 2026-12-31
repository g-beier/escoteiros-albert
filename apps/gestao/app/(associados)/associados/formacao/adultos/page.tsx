import { redirect } from "next/navigation";
import { PageBody } from "@geas/ui";
import { EmptyState } from "@geas/ui/components/empty-state";
import { SectionCard } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/associates/app-header";
import { AddAdultButton } from "@/components/associates/training/adult-dialog";
import { AdultFilters } from "@/components/associates/training/adult-filters";
import { AdultsTable } from "@/components/associates/training/adults-table";
import { TrainingHeader } from "@/components/associates/training/training-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayISO } from "@/lib/associates/model";
import { filterAdults, type AdultSearch } from "@/lib/associates/training-filter";
import * as training from "@/lib/server/associates/training";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Formação" };

/** Formação › Adultos (aba Necessidades do Doc 19): por APF, a situação e as necessidades de cada adulto, hoje. */
export default async function TrainingAdultsPage({ searchParams }: { searchParams: Promise<AdultSearch> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("formacao:ver")) redirect("/associados");
  const { db, groupId } = member;
  const today = todayISO();
  const [all, courses] = await Promise.all([training.adults(db, groupId, today), training.courses(db, groupId)]);
  const canEdit = member.can("formacao:editar");
  const result = filterAdults(all, search);

  return (
    <div className="shell">
      <AppHeader current="/associados/formacao/adultos" member={member} />
      <PageBody>
        <TrainingHeader
          current="adultos"
          member={member}
          actions={canEdit && <AddAdultButton adults={all} courses={courses} today={today} />}
        >
          <AdultFilters path="/associados/formacao/adultos" search={search} result={result} />
        </TrainingHeader>
        <SectionCard aria-label="Adultos por APF">
          {result.shown.length ? (
            <AdultsTable groups={result.shown} adults={all} courses={courses} today={today} canEdit={canEdit} />
          ) : (
            <EmptyState
              art={result.total ? "filtered" : "start"}
              title={result.total ? "Nenhum adulto com estes filtros." : "Nenhum adulto no plano."}
              description={
                result.total
                  ? "Mude ou limpe os filtros para ver os demais."
                  : "Entram aqui os adultos ativos com função de escotista ou dirigente."
              }
            />
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}
