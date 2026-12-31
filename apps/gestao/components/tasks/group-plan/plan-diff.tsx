import { IconMinus, IconPencil, IconPlus } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import type { DiffPart, ItemDiff } from "@/lib/tasks/group-plan-diff";

const KINDS = [
  { kind: "evento", title: "Eventos" },
  { kind: "acao", title: "Ações" },
  { kind: "meta", title: "Metas" },
  { kind: "indicador", title: "Indicadores e diagnóstico" },
] as const;
const OPS = {
  entrou: { label: "Entrou", variant: "success", icon: IconPlus },
  saiu: { label: "Saiu", variant: "destructive", icon: IconMinus },
  mudou: { label: "Mudou", variant: "info", icon: IconPencil },
} as const;

/** Riscado = como era; sublinhado = como ficou. `ins`/`del` levam o sentido a quem não vê a cor. */
function Parts({ parts }: { parts: DiffPart[] }) {
  return parts.map((part, index) =>
    part.op === "saiu" ? (
      <del key={index} className="rounded-xs bg-destructive/10 text-destructive decoration-1">
        {part.text}
      </del>
    ) : part.op === "entrou" ? (
      <ins
        key={index}
        className="rounded-xs bg-success/15 font-medium text-foreground decoration-success underline-offset-3"
      >
        {part.text}
      </ins>
    ) : (
      <span key={index}>{part.text}</span>
    ),
  );
}

/** `hidden`: alterações que o filtro "Só do Plano de Grupo" escondeu. */
export function PlanDiff({ items, year, hidden }: { items: ItemDiff[]; year: number; hidden: number }) {
  if (!items.length)
    return hidden ? (
      <EmptyState
        title="Nenhuma alteração no Plano de Grupo"
        description={`${hidden === 1 ? "Há 1 alteração" : `Há ${hidden} alterações`} em outras ações e eventos do ano: desligue o filtro para ver.`}
      />
    ) : (
      <EmptyState title="Nenhuma alteração" description="O ano está igual nas duas pontas da comparação." />
    );
  const hrefOf = (item: ItemDiff) =>
    item.op === "saiu"
      ? null
      : item.kind === "acao"
        ? `/acoes/${item.id}`
        : item.kind === "evento"
          ? `/acoes/eventos?ano=${year}#evento-${item.id}`
          : null;
  return KINDS.map(({ kind, title }) => {
    const list = items.filter((item) => item.kind === kind);
    if (!list.length) return null;
    return (
      <SectionCard key={kind}>
        <SectionHeader title={title}>
          <SectionCount>{`${list.length} ${list.length === 1 ? "alteração" : "alterações"}`}</SectionCount>
        </SectionHeader>
        <ul className="m-0 list-none divide-y p-0">
          {list.map((item) => {
            const { label, variant, icon: Icon } = OPS[item.op];
            const href = hrefOf(item);
            return (
              <li key={item.id} className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-4">
                <span>
                  <Badge variant={variant}>
                    <Icon aria-hidden /> {label}
                  </Badge>
                </span>
                <div className="grid min-w-0 gap-1.5">
                  <p className="m-0 max-w-prose font-medium text-pretty" data-copy>
                    <span className="num text-muted-foreground">{item.codes.join(", ")}</span>{" "}
                    {href ? (
                      <Link href={href} className="underline-offset-2 hover:underline">
                        {item.title}
                      </Link>
                    ) : (
                      item.title
                    )}
                  </p>
                  <dl className="m-0 grid gap-x-4 gap-y-1 sm:grid-cols-[8rem_minmax(0,1fr)]">
                    {item.fields.map((field) => (
                      <div key={field.label} className="contents">
                        <dt className="text-xs leading-5 font-medium text-muted-foreground">{field.label}</dt>
                        <dd className="m-0 max-w-prose break-words whitespace-pre-line" data-copy>
                          <Parts parts={field.parts} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </li>
            );
          })}
        </ul>
      </SectionCard>
    );
  });
}
