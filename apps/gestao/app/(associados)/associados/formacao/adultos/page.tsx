import { redirect } from "next/navigation";
import { PageBody } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { EmptyState } from "@geas/ui/components/empty-state";
import { SectionCard } from "@geas/ui/components/section-card";
import { IconUserExclamation, IconUsersGroup } from "@tabler/icons-react";
import { AppHeader } from "@/components/associates/app-header";
import { AddAdultButton } from "@/components/associates/training/adult-dialog";
import { AdultsTable } from "@/components/associates/training/adults-table";
import { TrainingFilters } from "@/components/associates/training/training-filters";
import { TrainingHeader } from "@/components/associates/training/training-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { matchesQuery } from "@/lib/associates/list";
import { todayISO } from "@/lib/associates/model";
import { groupByAdvisor, inPlan, lacksAdvisor, LINE_CHOICES, lineKey, lineLabel } from "@/lib/associates/training";
import * as training from "@/lib/server/associates/training";
import { pageSession } from "@/lib/server/session";

type Search = { q?: string; linha?: string; apf?: string };

/** Formação › Adultos (aba Necessidades do Doc 19): por APF, a situação e as necessidades de cada adulto, hoje. */
export default async function TrainingAdultsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("formacao:ver")) redirect("/associados");
  const { db, groupId } = member;
  const today = todayISO();
  const [all, courses] = await Promise.all([training.adults(db, groupId, today), training.courses(db, groupId)]);
  const canEdit = member.can("formacao:editar");
  const groups = groupByAdvisor(all);
  const total = all.filter(inPlan).length;
  const without = groups.flatMap((g) => g.adults).filter((a) => lacksAdvisor(a.issues)).length;
  const needsReview = (g: (typeof groups)[number]) =>
    g.advisor !== null && (g.overloaded || g.adults.some((a) => a.issues.length > 0 && !lacksAdvisor(a.issues)));
  const toReview = groups.filter(needsReview).length;

  const shown = groups
    .map((group) => ({
      ...group,
      adults: group.adults.filter(
        ({ adult, issues }) =>
          matchesQuery(
            [adult.name, adult.nickname, group.advisor?.name, group.advisor?.nickname].filter(Boolean).join(" "),
            search.q ?? "",
          ) &&
          (!search.linha || adult.lines.some((l) => lineKey(l) === search.linha)) &&
          (search.apf !== "sem" || lacksAdvisor(issues)),
      ),
    }))
    .filter((group) => group.adults.length > 0 && (search.apf !== "rever" || needsReview(group)));
  const count = shown.reduce((sum, g) => sum + g.adults.length, 0);
  const special = (value: string) => {
    const next = new URLSearchParams();
    if (search.q) next.set("q", search.q);
    if (search.linha) next.set("linha", search.linha);
    if (search.apf !== value) next.set("apf", value);
    return `/associados/formacao/adultos${next.size ? `?${next}` : ""}`;
  };

  return (
    <div className="shell">
      <AppHeader current="/associados/formacao/adultos" member={member} />
      <PageBody>
        <TrainingHeader
          current="adultos"
          member={member}
          actions={canEdit && <AddAdultButton adults={all} courses={courses} today={today} />}
        >
          <TrainingFilters
            clearable={["q", "linha", "apf"]}
            selects={[
              {
                param: "linha",
                label: "Linha/ramo",
                emptyLabel: "Todas",
                options: LINE_CHOICES.map((ref) => ({ value: lineKey(ref), label: lineLabel(ref) })),
              },
            ]}
            specials={
              <>
                {(without > 0 || search.apf === "sem") && (
                  <AttentionLink href={special("sem")} active={search.apf === "sem"} icon={<IconUserExclamation />}>
                    {without} sem APF
                  </AttentionLink>
                )}
                {(toReview > 0 || search.apf === "rever") && (
                  <AttentionLink
                    href={special("rever")}
                    active={search.apf === "rever"}
                    icon={<IconUsersGroup />}
                    title="APFs acima da referência de assessorandos ou sem o nível recomendado"
                  >
                    {toReview} {toReview === 1 ? "APF a rever" : "APFs a rever"}
                  </AttentionLink>
                )}
              </>
            }
            result={count === total ? `${total} adultos` : `${count} de ${total} adultos`}
          />
        </TrainingHeader>
        <SectionCard aria-label="Adultos por APF">
          {shown.length ? (
            <AdultsTable groups={shown} adults={all} courses={courses} today={today} canEdit={canEdit} />
          ) : (
            <EmptyState
              title={total ? "Nenhum adulto com estes filtros." : "Nenhum adulto no plano."}
              description={
                total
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
