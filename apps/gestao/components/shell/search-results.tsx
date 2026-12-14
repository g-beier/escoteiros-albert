import { upperCaseName } from "@geas/ui/lib/text";
import { Link } from "@geas/ui/components/link";
import { IconChevronRight } from "@tabler/icons-react";
import { buttonVariants } from "@geas/ui/components/button";
import { SectionCard } from "@geas/ui/components/section-card";
import { cn } from "@geas/ui/lib/utils";
import { SaleMark } from "@/components/inventory/sale-mark";
import { placementLabel } from "@/lib/associates/model";
import { SEARCH_SHOWN, type SearchFound } from "@/lib/server/search";

const ROW_LINK = "flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-muted";

/**
 * Resultados da busca geral, por módulo: materiais (estoque; abaixo do mínimo em vermelho) e associados (ramo, seção).
 * `materialHref` diz aonde o material leva (no Registro rápido, as ações rápidas); `withdrawHref`, se
 * houver, põe "Retirar" nas linhas com estoque. `empty` completa a mensagem de nada encontrado.
 */
export function SearchResults({
  found,
  materialHref,
  withdrawHref,
  empty,
}: {
  found: SearchFound;
  materialHref: (id: string) => string;
  withdrawHref?: (id: string) => string;
  empty?: string;
}) {
  const { search, materials, associates } = found;
  if (!search) return null;
  return (
    <SectionCard aria-label={`Resultados para “${search}”`}>
      {materials.length === 0 && associates.length === 0 ? (
        <p className="m-0 px-4 py-6 text-center text-xs text-muted-foreground">
          Nada encontrado para “{search}”. Tente outra palavra{empty ?? ""}.
        </p>
      ) : (
        <>
          {materials.length > 0 && (
            <ResultGroup
              title="Materiais"
              more={materials.length > SEARCH_SHOWN ? `Mais de ${SEARCH_SHOWN}: refine a busca.` : undefined}
            >
              {materials.slice(0, SEARCH_SHOWN).map((row) => {
                const withdraw = withdrawHref && row.quantity > 0;
                return (
                  <li
                    key={row.id}
                    className="flex items-center border-t transition-colors first:border-t-0 has-[>a:first-child:hover]:bg-muted"
                  >
                    {/* O fundo do hover é da linha toda (atrás do "Retirar" também), não só do link. */}
                    <Link href={materialHref(row.id)} className={cn(ROW_LINK, "min-w-0 flex-1 hover:bg-transparent")}>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm">
                          <span className="truncate">{row.name}</span>
                          {row.for_sale && <SaleMark priceCents={row.sale_price_cents} />}
                        </span>
                        <span
                          className={cn(
                            "block num text-xs text-muted-foreground",
                            row.below_minimum && "text-destructive",
                          )}
                        >
                          {row.quantity} em estoque{row.below_minimum && " · abaixo do mínimo"}
                        </span>
                      </span>
                      {/* Com "Retirar" ao lado, a seta sobraria: dois alvos colados. */}
                      {!withdraw && <IconChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                    </Link>
                    {withdraw && (
                      <Link
                        href={withdrawHref(row.id)}
                        aria-label={`Retirar ${row.name}`}
                        className={cn(buttonVariants({ variant: "outline" }), "mr-3 h-11 px-3 text-sm")}
                      >
                        Retirar
                      </Link>
                    )}
                  </li>
                );
              })}
            </ResultGroup>
          )}
          {associates.length > 0 && (
            <ResultGroup
              title="Associados"
              more={associates.length > SEARCH_SHOWN ? `Mais de ${SEARCH_SHOWN}: refine a busca.` : undefined}
            >
              {associates.slice(0, SEARCH_SHOWN).map((person) => (
                <li key={person.id} className="border-t first:border-t-0">
                  <Link href={`/associados/${person.id}`} className={ROW_LINK}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{upperCaseName(person.name)}</span>
                      <span className="block truncate text-xs text-muted-foreground">{placementLabel(person)}</span>
                    </span>
                    <IconChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ResultGroup>
          )}
        </>
      )}
    </SectionCard>
  );
}

/** Grupo de resultados (Materiais, Associados), com subtítulo. */
function ResultGroup({ title, more, children }: { title: string; more?: string; children: React.ReactNode }) {
  return (
    <div className="border-t first:border-t-0">
      <h3 className="m-0 bg-muted px-4 py-1.5 text-xs font-semibold text-muted-foreground">{title}</h3>
      <ul className="m-0 list-none p-0">{children}</ul>
      {more && <p className="m-0 border-t px-4 py-2 text-xs text-muted-foreground">{more}</p>}
    </div>
  );
}
