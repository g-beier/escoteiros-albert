"use client";

import { useActionState } from "react";
import { IconListCheck } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { startEffectuation } from "@/app/(associados)/associados/inscricao/actions";
import { enrollmentFlowLabels, type EnrollmentFlow, type EnrollmentOutcome } from "@/lib/associates/enrollment";
import { dateBR } from "@/lib/format";

export type EnrollmentSummary = {
  id: string;
  flow: EnrollmentFlow;
  startedAt: string;
  finishedAt: string | null;
  outcome: EnrollmentOutcome | null;
  /** Itens ainda sem marcar (só das em andamento). */
  pending: number;
  /** Os próximos itens sem marcar, pelo nome (até três). */
  next?: string[];
};

/**
 * No perfil de um jovem: a inscrição ou efetivação em andamento (continuar), ou, para um provisório sem efetivação
 * aberta, o botão que a começa; e as concluídas, com o registro do que foi feito.
 */
export function EnrollmentCard({
  associateId,
  enrollments,
  canStart,
}: {
  associateId: string;
  enrollments: EnrollmentSummary[];
  /** Provisório ativo, sem efetivação aberta, e quem vê pode escrever. */
  canStart: boolean;
}) {
  const [state, action, pending] = useActionState(
    async (previous: ActionResult, data: FormData) => startEffectuation(previous, data),
    {} as ActionResult,
  );
  useActionToast(state);
  const open = enrollments.filter((e) => !e.finishedAt);
  const done = enrollments.filter((e) => e.finishedAt);
  if (!open.length && !done.length && !canStart) return null;
  return (
    <SectionCard id="inscricao" className="scroll-mt-4" aria-labelledby="enrollment-card-title">
      <SectionHeader titleId="enrollment-card-title" title="Inscrição no grupo (POP 01)" />
      <div className="grid gap-3 p-4 text-sm">
        <p className="m-0 text-muted-foreground">
          O passo a passo do POP 01 com este jovem: conversas, documentos entregues e conferências, com quem marcou cada
          item e quando. Os dados do cadastro ficam nesta ficha.
        </p>
        {open.map((e) => (
          <div key={e.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <IconListCheck className="size-4 text-primary" aria-hidden />
              <span>
                <strong>{enrollmentFlowLabels[e.flow]} em andamento</strong>
                <span className="text-muted-foreground">
                  {" "}
                  · {e.pending ? `${e.pending} ${e.pending === 1 ? "item" : "itens"} sem marcar` : "tudo marcado"}
                </span>
                {e.next && e.next.length > 0 && (
                  <span className="block text-xs text-muted-foreground">
                    Falta: {e.next.join("; ")}
                    {e.pending > e.next.length ? "…" : ""}
                  </span>
                )}
              </span>
            </span>
            <Link href={`/associados/inscricao/${e.id}`} className={buttonVariants({ size: "sm" })}>
              Continuar
            </Link>
          </div>
        ))}
        {canStart && (
          <form action={action} className="flex flex-wrap items-center justify-between gap-2">
            <input type="hidden" name="associateId" value={associateId} />
            <span className="text-muted-foreground">
              Registro provisório: continuidade, ficha médica, pagamento, admissão e acolhida.
            </span>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Abrindo…" : "Efetivar registro"}
            </Button>
          </form>
        )}
        {done.length > 0 && (
          <ul className="m-0 grid list-none gap-1 p-0 text-xs text-muted-foreground">
            {done.map((e) => (
              <li key={e.id}>
                <Link href={`/associados/inscricao/${e.id}`}>
                  {enrollmentFlowLabels[e.flow]} {e.outcome === "desistencia" ? "encerrada (desistência)" : "concluída"}{" "}
                  em {dateBR(e.finishedAt!.slice(0, 10))}: ver o registro
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  );
}
