"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { EmptyState } from "@geas/ui/components/empty-state";
import { FilterBar, SearchField } from "@geas/ui/components/filter-bar";
import { Link } from "@geas/ui/components/link";
import { SectionCard } from "@geas/ui/components/section-card";
import { decideTasks, setPlanStatus, type YearDecision } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { searchKey } from "@/components/tasks/fields";
import { TrackingButton } from "@/components/tasks/tracking-dialog";

export type OpenItem = { id: string; title: string; who: string; when: string; missing: string };

/** O que ficou em aberto no ano, para decidir uma a uma ou várias de uma vez; sem nada em aberto, encerrar. */
export function YearClose({
  planId,
  year,
  items,
  hasNext,
  can,
}: {
  planId: string;
  year: number;
  items: OpenItem[];
  /** Já existe o ano seguinte. */
  hasNext: boolean;
  can: { carry: boolean; mark: boolean; cancel: boolean };
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [q, setQ] = useState("");
  const [saving, start] = useTransition();
  const words = searchKey(q).split(/\s+/).filter(Boolean);
  const visible = items.filter((item) => {
    const key = searchKey(`${item.title} ${item.who}`);
    return words.every((word) => key.includes(word));
  });
  // o que já foi decidido saiu da lista
  const chosen = items.filter((item) => picked.has(item.id)).map((item) => item.id);
  const all = visible.length > 0 && visible.every((item) => picked.has(item.id));
  const next = year + 1;
  const count = chosen.length === 1 ? "1 ação" : `${chosen.length} ações`;
  const back = `/acoes/plano-de-grupo/balanco?plano=${year}`;

  const decide = async (decision: YearDecision, title: string, description: string, confirmLabel: string) => {
    if (!(await confirmAction({ title, description, confirmLabel, destructive: false }))) return;
    start(async () => {
      const result = await decideTasks(planId, chosen, decision);
      if (result.error) toast.error(result.error);
      else {
        toast.success(result.success);
        setPicked(new Set());
      }
    });
  };
  const close = async () => {
    if (
      !(await confirmAction({
        title: `Encerrar o ano de ${year}?`,
        description: "Nada mais muda nele, nem as marcas. Quem revisa as Ações pode desfazer.",
        confirmLabel: "Encerrar o ano",
        destructive: false,
      }))
    )
      return;
    start(async () => {
      const result = await setPlanStatus(planId, "encerrado");
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success);
      router.push(back);
    });
  };

  if (!items.length)
    return (
      <SectionCard>
        <EmptyState
          title="Nada em aberto"
          description={`Todas as ações de ${year} têm resposta. Depois de encerrado, o ano fica só para consulta.`}
          action={
            <Button onClick={() => void close()} disabled={saving}>
              Encerrar o ano
            </Button>
          }
        />
      </SectionCard>
    );
  return (
    <>
      <FilterBar>
        <SearchField
          label="Buscar ação ou responsável"
          placeholder="Buscar ação ou responsável"
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
      </FilterBar>
      <SectionCard aria-label="Ações em aberto">
        {visible.length > 0 ? (
          <>
            <label className="flex cursor-pointer items-center gap-3 border-b bg-muted px-4 py-2 text-xs font-semibold text-muted-foreground">
              <Checkbox
                checked={all}
                onCheckedChange={(on) =>
                  setPicked((current) => {
                    const after = new Set(current);
                    for (const item of visible)
                      if (on === true) after.add(item.id);
                      else after.delete(item.id);
                    return after;
                  })
                }
              />
              Marcar todas ({visible.length})
            </label>
            <ul className="m-0 list-none divide-y p-0">
              {visible.map((item) => (
                <li
                  key={item.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 px-4 py-2.5 text-sm md:grid-cols-[auto_minmax(0,1fr)_13rem_11rem_7rem]"
                >
                  <Checkbox
                    className="mt-0.5"
                    checked={picked.has(item.id)}
                    aria-label={item.title}
                    onCheckedChange={(on) =>
                      setPicked((current) => {
                        const after = new Set(current);
                        if (on === true) after.add(item.id);
                        else after.delete(item.id);
                        return after;
                      })
                    }
                  />
                  <TrackingButton
                    taskId={item.id}
                    title="Acompanhar a ação"
                    className="cursor-pointer justify-self-start text-left font-medium text-pretty underline-offset-2 hover:underline"
                  >
                    {item.title}
                  </TrackingButton>
                  <span className="text-xs leading-5 max-md:col-start-2">{item.missing}</span>
                  <span className="text-xs leading-5 text-muted-foreground max-md:col-start-2">{item.who}</span>
                  <span className="num text-xs leading-5 text-muted-foreground max-md:col-start-2">{item.when}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <EmptyState title="Nada encontrado" description="Mude a busca." />
        )}
      </SectionCard>
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 border-t bg-background py-3">
        <p className="m-0 mr-auto text-sm" aria-live="polite">
          <strong className="num">{chosen.length}</strong> de {items.length} em aberto
        </p>
        <Link href={back} className={buttonVariants({ variant: "ghost" })}>
          Voltar ao balanço
        </Link>
        {can.cancel && (
          <Button
            variant="outline"
            disabled={saving || !chosen.length}
            onClick={() =>
              void decide(
                "cancelar",
                `Cancelar ${count}?`,
                "Continuam nas listas como canceladas. A ação de um evento cancela o evento.",
                "Cancelar ações",
              )
            }
          >
            Cancelar ações
          </Button>
        )}
        {can.mark && (
          <Button
            variant="outline"
            disabled={saving || !chosen.length}
            onClick={() =>
              void decide(
                "nao_feita",
                `Dar ${count} por não ${chosen.length === 1 ? "feita" : "feitas"}?`,
                "As caixas que ficaram vazias recebem NÃO. O que já foi marcado continua.",
                "Dar por não feitas",
              )
            }
          >
            Dar por não feitas
          </Button>
        )}
        {can.carry && can.mark && (
          <Button
            disabled={saving || !chosen.length || !hasNext}
            title={hasNext ? undefined : `Crie antes o ano de ${next}`}
            onClick={() =>
              void decide(
                "levar",
                `Levar ${count} para ${next}?`,
                `São criadas de novo em ${next}, um ano depois, e aqui as caixas vazias recebem NÃO. Um evento leva a data a definir.`,
                `Levar para ${next}`,
              )
            }
          >
            Levar para {next}
          </Button>
        )}
      </div>
    </>
  );
}
