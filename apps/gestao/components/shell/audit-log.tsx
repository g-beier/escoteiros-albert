import { SectionCard } from "@geas/ui/components/section-card";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { auditQuery, type AuditFilters, type AuditItem } from "@/lib/audit";

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/**
 * Histórico de alterações de um módulo (067): uma linha por evento (quando, quem, o quê, em qual registro e o que
 * mudou), do mais recente para o mais antigo, em páginas (`antes` = id do último mostrado).
 */
export function AuditLog({
  items,
  filters,
  path,
  hasMore,
}: {
  items: AuditItem[];
  filters: AuditFilters;
  path: string;
  hasMore: boolean;
}) {
  const last = items.at(-1);
  return (
    <SectionCard aria-label="Alterações">
      {items.length === 0 ? (
        <p className="m-0 px-5 py-4 text-sm text-muted-foreground">
          {filters.before ? "Não há alterações mais antigas." : "Nenhuma alteração encontrada com estes filtros."}
        </p>
      ) : (
        <ol className="m-0 list-none divide-y p-0">
          {items.map((item) => (
            <li key={item.id} className="px-5 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="min-w-0 text-sm">
                  <span className="font-semibold">{item.title}</span>
                  <span className="text-muted-foreground"> · {item.kind}</span>
                  {item.name && (
                    <>
                      {" "}
                      {item.href ? (
                        <Link href={item.href} className="font-medium">
                          {item.name}
                        </Link>
                      ) : (
                        <span className="font-medium">{item.name}</span>
                      )}
                    </>
                  )}
                </span>
                <span className="text-xs text-muted-foreground">
                  <time dateTime={item.at} className="num">
                    {dateTime.format(new Date(item.at))}
                  </time>{" "}
                  · {item.actor}
                </span>
              </div>
              {item.changes.length > 0 && (
                <dl className="m-0 mt-1 grid grid-cols-[minmax(8rem,max-content)_1fr] gap-x-3 gap-y-0.5 text-xs">
                  {item.changes.map((change, index) => (
                    <div key={index} className="contents">
                      <dt className="text-muted-foreground">{change.label}</dt>
                      <dd className="m-0 break-words">
                        {change.before !== undefined && (
                          <span className={change.after !== undefined ? "text-muted-foreground line-through" : ""}>
                            {change.before}
                          </span>
                        )}
                        {change.before !== undefined && change.after !== undefined && (
                          <span aria-label="passou a ser"> → </span>
                        )}
                        {change.after !== undefined && <span>{change.after}</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ol>
      )}
      {(filters.before || (hasMore && last)) && (
        <nav aria-label="Páginas" className="flex justify-between gap-3 border-t px-5 py-3">
          {filters.before ? (
            <Link href={`${path}${auditQuery(filters)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Mais recentes
            </Link>
          ) : (
            <span />
          )}
          {hasMore && last && (
            <Link
              href={`${path}${auditQuery(filters, { antes: String(last.id) })}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Mais antigas
            </Link>
          )}
        </nav>
      )}
    </SectionCard>
  );
}
