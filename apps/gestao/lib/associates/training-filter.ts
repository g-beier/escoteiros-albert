import { matchesQuery } from "./list";
import { groupByAdvisor, inPlan, lacksAdvisor, lineKey, type AdvisorGroup, type TrainingAdult } from "./training";

/** Filtros de Adultos e da Rede de APFs, na URL. `apf`: "sem" ou "rever". */
export type AdultSearch = { q?: string; linha?: string; apf?: string };

/** Os adultos do plano por APF, com os que atendem aos filtros (`shown`) e as contagens dos avisos. */
export function filterAdults(all: TrainingAdult[], search: AdultSearch) {
  const groups = groupByAdvisor(all);
  const needsReview = (group: AdvisorGroup) =>
    group.advisor !== null &&
    (group.overloaded || group.adults.some((a) => a.issues.length > 0 && !lacksAdvisor(a.issues)));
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
  return {
    shown,
    count: shown.reduce((sum, g) => sum + g.adults.length, 0),
    total: all.filter(inPlan).length,
    without: groups.flatMap((g) => g.adults).filter((a) => lacksAdvisor(a.issues)).length,
    toReview: groups.filter(needsReview).length,
  };
}
