"use client";

import { useActionState, type ReactNode } from "react";
import { IconArrowRight, IconCheck } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { startEffectuation } from "@/app/(associados)/associados/inscricao/actions";
import {
  enrollmentFlowHints,
  enrollmentFlowLabels,
  type EnrollmentFlow,
  type EnrollmentModality,
  type EnrollmentOutcome,
} from "@/lib/associates/enrollment";
import type { Registration } from "@/lib/associates/model";
import { dateBR } from "@/lib/format";

export type EnrollmentSummary = {
  id: string;
  flow: EnrollmentFlow;
  modality: EnrollmentModality;
  startedAt: string;
  finishedAt: string | null;
  outcome: EnrollmentOutcome | null;
  /** Itens ainda sem marcar (só das em andamento). */
  pending: number;
  /** Os próximos itens sem marcar, pelo nome (até três). */
  next?: string[];
};

type StageState = "feita" | "andamento" | "encerrada" | "pendente" | "fora";

/**
 * No perfil de um jovem, o POP 01 em duas etapas numeradas: 1 Inscrição (entrada no grupo) e 2 Registro definitivo
 * (antes de vencer o provisório). Cada etapa diz o que é, em que pé está e o que fazer: continuar, começar ou ver o
 * que foi feito. Definitivo direto tem só a inscrição.
 */
export function EnrollmentCard({
  associateId,
  enrollments,
  registration,
  provisionalDueOn,
  canStart,
}: {
  associateId: string;
  enrollments: EnrollmentSummary[];
  registration: Registration;
  provisionalDueOn: string | null;
  /** Provisório ativo, sem registro definitivo aberto, e quem vê pode escrever. */
  canStart: boolean;
}) {
  const [state, action, starting] = useActionState(
    async (previous: ActionResult, data: FormData) => startEffectuation(previous, data),
    {} as ActionResult,
  );
  useActionToast(state);
  const latest = (flow: EnrollmentFlow) =>
    enrollments.filter((e) => e.flow === flow).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const inscription = latest("inscricao");
  const definitive = latest("efetivacao");
  const direct = inscription?.modality === "definitivo" && !definitive;
  if (!inscription && !definitive && registration !== "provisorio") return null;

  const stageOf = (e: EnrollmentSummary | undefined): StageState =>
    !e ? "fora" : !e.finishedAt ? "andamento" : e.outcome === "desistencia" ? "encerrada" : "feita";
  const secondState: StageState = definitive
    ? stageOf(definitive)
    : registration === "provisorio"
      ? "pendente"
      : "feita";

  return (
    <SectionCard id="inscricao" className="scroll-mt-4" aria-labelledby="enrollment-card-title">
      <SectionHeader
        titleId="enrollment-card-title"
        title="Inscrição pelo POP 01"
        description={
          direct
            ? "Registro definitivo direto: uma etapa só. Cada item marcado no assistente guarda quem marcou e quando."
            : "Duas etapas, em ordem. Cada item marcado no assistente guarda quem marcou e quando."
        }
      >
        <Link
          href="/pops/inscricao-de-jovens"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          Ver o POP 01 <IconArrowRight className="size-3.5" aria-hidden />
        </Link>
      </SectionHeader>
      <ol className="m-0 grid list-none p-0">
        <Stage
          number={1}
          flow="inscricao"
          state={stageOf(inscription)}
          status={
            !inscription
              ? "Feita antes do assistente: sem registro dos itens."
              : statusText(inscription, inscription.modality === "provisorio" ? "entrou com registro provisório" : null)
          }
          next={inscription && !inscription.finishedAt ? inscription.next : undefined}
          more={inscription && !inscription.finishedAt ? inscription.pending : 0}
          action={inscription && <OpenLink enrollment={inscription} />}
        />
        {!direct && (
          <Stage
            number={2}
            flow="efetivacao"
            state={secondState}
            status={
              definitive
                ? statusText(
                    definitive,
                    !definitive.finishedAt && registration === "provisorio" && provisionalDueOn
                      ? `provisório até ${dateBR(provisionalDueOn)}`
                      : null,
                  )
                : registration === "provisorio"
                  ? `Ainda não começou${provisionalDueOn ? ` · provisório até ${dateBR(provisionalDueOn)}` : ""}${
                      inscription && !inscription.finishedAt ? " · abre quando a inscrição for concluída" : ""
                    }.`
                  : "Registro definitivo no cadastro (feito antes do assistente)."
            }
            next={definitive && !definitive.finishedAt ? definitive.next : undefined}
            more={definitive && !definitive.finishedAt ? definitive.pending : 0}
            action={
              definitive ? (
                <OpenLink enrollment={definitive} />
              ) : (
                canStart &&
                (!inscription || inscription.finishedAt) && (
                  <form action={action}>
                    <input type="hidden" name="associateId" value={associateId} />
                    <Button type="submit" size="sm" disabled={starting}>
                      {starting ? "Abrindo…" : "Começar"}
                    </Button>
                  </form>
                )
              )
            }
          />
        )}
      </ol>
    </SectionCard>
  );
}

function statusText(e: EnrollmentSummary, extra: string | null) {
  if (!e.finishedAt)
    return `Em andamento desde ${dateBR(e.startedAt.slice(0, 10))} · ${
      e.pending ? `${e.pending} ${e.pending === 1 ? "item" : "itens"} sem marcar` : "tudo marcado, falta concluir"
    }${extra ? ` · ${extra}` : ""}.`;
  const day = dateBR(e.finishedAt.slice(0, 10));
  if (e.outcome === "desistencia") return `Encerrada em ${day}: desistência.`;
  return `Concluída em ${day}${extra ? ` · ${extra}` : ""}.`;
}

function OpenLink({ enrollment }: { enrollment: EnrollmentSummary }) {
  return enrollment.finishedAt ? (
    <Link href={`/associados/inscricao/${enrollment.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
      Ver o que foi feito
    </Link>
  ) : (
    <Link href={`/associados/inscricao/${enrollment.id}`} className={buttonVariants({ size: "sm" })}>
      Continuar
    </Link>
  );
}

function Stage({
  number,
  flow,
  state,
  status,
  next,
  more,
  action,
}: {
  number: number;
  flow: EnrollmentFlow;
  state: StageState;
  status: string;
  next?: string[];
  more: number;
  action?: ReactNode;
}) {
  const done = state === "feita" || state === "fora";
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-b px-4 py-3 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
      <span
        aria-hidden
        className={cn(
          "grid size-7 place-items-center rounded-full border num text-xs font-semibold",
          done
            ? "border-primary bg-primary text-primary-foreground"
            : state === "andamento"
              ? "border-primary bg-brand-purple-soft text-foreground"
              : "border-border text-muted-foreground",
        )}
      >
        {done ? <IconCheck className="size-4" /> : number}
      </span>
      <div className="grid gap-0.5 text-sm">
        <span className="font-semibold">
          <span className="sr-only">Etapa {number}: </span>
          {enrollmentFlowLabels[flow]}
        </span>
        <span className="text-xs text-muted-foreground">{enrollmentFlowHints[flow]}</span>
        <span className={cn("mt-1", state === "andamento" && "font-medium")}>{status}</span>
        {next && next.length > 0 && (
          <span className="text-xs text-muted-foreground">
            Falta: {next.join("; ")}
            {more > next.length ? "…" : ""}
          </span>
        )}
      </div>
      {action && <div className="col-start-2 sm:col-start-3 sm:row-start-1 sm:self-center">{action}</div>}
    </li>
  );
}
