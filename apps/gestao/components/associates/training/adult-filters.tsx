import { AttentionLink } from "@geas/ui/components/attention-link";
import { IconUserExclamation, IconUsersGroup } from "@tabler/icons-react";
import { LINE_CHOICES, lineKey, lineLabel } from "@/lib/associates/training";
import type { AdultSearch, filterAdults } from "@/lib/associates/training-filter";
import { TrainingFilters } from "./training-filters";

/** Filtros de Adultos e da Rede de APFs: busca, linha/ramo e os avisos sobre os APFs. */
export function AdultFilters({
  path,
  search,
  byLine = true,
  result: { count, total, without, toReview },
}: {
  path: string;
  search: AdultSearch;
  /** A Rede escolhe a linha/ramo no próprio grafo. */
  byLine?: boolean;
  result: ReturnType<typeof filterAdults>;
}) {
  const special = (value: string) => {
    const next = new URLSearchParams();
    if (search.q) next.set("q", search.q);
    if (search.linha) next.set("linha", search.linha);
    if (search.apf !== value) next.set("apf", value);
    return next.size ? `${path}?${next}` : path;
  };
  return (
    <TrainingFilters
      clearable={["q", "linha", "apf"]}
      selects={
        byLine
          ? [
              {
                param: "linha",
                label: "Linha/ramo",
                emptyLabel: "Todas",
                options: LINE_CHOICES.map((ref) => ({ value: lineKey(ref), label: lineLabel(ref) })),
              },
            ]
          : []
      }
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
  );
}
