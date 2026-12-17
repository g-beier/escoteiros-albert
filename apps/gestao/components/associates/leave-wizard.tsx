"use client";

import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";
import { IconCheck, IconExternalLink, IconInfoCircle } from "@tabler/icons-react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Alert, AlertDescription } from "@geas/ui/components/alert";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { Textarea } from "@geas/ui/components/textarea";
import { Toggle } from "@geas/ui/components/toggle";
import { WizardFooter, WizardPanel, WizardSteps } from "@geas/ui/components/wizard";
import { upperCaseName } from "@geas/ui/lib/text";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { leaveAssociates, setAccessRemoved } from "@/app/(associados)/associados/desligamento/actions";
import { directorateLabels } from "@/lib/associates/controls";
import {
  pendencyView,
  removalProgress,
  type LeavePendency,
  type LeavePerson,
  type RemovalGroup,
} from "@/lib/associates/leaving";
import { dateBR, formatCents } from "@/lib/format";
import { Field } from "./associate-form";

const STEPS = [
  { id: "dados", label: "Data e motivo" },
  { id: "pendencias", label: "Financeiro" },
  { id: "confirmar", label: "Confirmar" },
  { id: "remover", label: "Remover acessos" },
  { id: "resumo", label: "Resumo" },
] as const;
type Step = (typeof STEPS)[number]["id"];

const names = (people: readonly { name: string }[]) => people.map((p) => upperCaseName(p.name)).join(", ");
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Assistente de desligamento: data e motivo → pendências no Financeiro ("Ciente" quando há, ou quando quem desliga
 * não vê o Financeiro) → confirmar (grava a saída; o banco abre os "a remover") → remover acessos, item a item, com
 * a instrução do item → resumo. Retomável: com todos já desligados, abre direto em "Remover acessos".
 */
export function LeaveWizard({
  people,
  groups,
  pendencies,
  canReadFinance,
  canRemove,
  today,
}: {
  people: LeavePerson[];
  groups: RemovalGroup[];
  pendencies: LeavePendency[];
  canReadFinance: boolean;
  canRemove: boolean;
  today: string;
}) {
  const leaving = people.filter((p) => p.active);
  const [step, setStep] = useState<Step>(leaving.length ? "dados" : "remover");
  const [day, setDay] = useState(today);
  const [reason, setReason] = useState("");
  const [aware, setAware] = useState(false);
  // desligou nesta visita: o resumo diz a data (a lista de pessoas já veio desligada do servidor)
  const [leftNow, setLeftNow] = useState<{ count: number; day: string } | null>(null);
  const view = pendencyView(canReadFinance, pendencies);
  const preview = groups.flatMap((g) => g.tasks.filter((t) => t.state === "vai_remover").map(() => g.key));

  const [state, action, leavingNow] = useActionState(async (previous: ActionResult, data: FormData) => {
    const result = await leaveAssociates(previous, data);
    if (!result.error) {
      setLeftNow({ count: leaving.length, day });
      setStep("remover");
    }
    return result;
  }, {});
  useActionToast(state);

  return (
    <div className="grid gap-5">
      <WizardSteps steps={STEPS} current={step} label="Passos do desligamento" />

      {step === "dados" && (
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            setStep("pendencias");
          }}
        >
          <WizardPanel
            title={
              leaving.length === 1
                ? `Desligar ${upperCaseName(leaving[0]!.name)}`
                : `Desligar ${leaving.length} associados`
            }
            description="Sai do efetivo a partir da data. O histórico fica; reingressar abre um novo período."
          >
            {leaving.length > 1 && <p className="m-0 text-sm">{names(leaving)}</p>}
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <Field id="leave-date" label="Data do desligamento">
                <Input
                  id="leave-date"
                  type="date"
                  required
                  max={today}
                  value={day}
                  onChange={(event) => setDay(event.target.value)}
                  className="num"
                />
              </Field>
              <Field id="leave-reason" label="Motivo (opcional)" className="sm:col-span-2">
                <Textarea
                  id="leave-reason"
                  maxLength={120}
                  rows={2}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Ex.: mudou de cidade"
                />
              </Field>
            </div>
            <AccessPreview groups={groups} count={preview.length} />
            {people.length > leaving.length && (
              <p className="m-0 text-xs text-muted-foreground">
                {names(people.filter((p) => !p.active))}{" "}
                {people.length - leaving.length === 1 ? "já está desligado" : "já estão desligados"}: entra só na
                remoção de acessos.
              </p>
            )}
          </WizardPanel>
          <WizardFooter>
            <Button type="submit" size="lg">
              Continuar
            </Button>
          </WizardFooter>
        </form>
      )}

      {step === "pendencias" && (
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            if (view === "nada" || aware) setStep("confirmar");
          }}
        >
          <WizardPanel
            title="Pendências no Financeiro"
            description="Mensalidades atrasadas no ano e saldo em aberto em Devedores. O desligamento não as apaga: continuam no Financeiro."
          >
            {view === "nada" && (
              <p className="m-0 flex items-center gap-2 text-sm">
                <IconCheck className="size-4 text-success" aria-hidden /> Nenhuma mensalidade atrasada nem dívida em
                aberto.
              </p>
            )}
            {view === "sem_acesso" && (
              <Alert>
                <IconInfoCircle aria-hidden />
                <AlertDescription>
                  Você não vê o Financeiro. Confira com a tesouraria se há mensalidades atrasadas ou dívidas em aberto
                  antes de desligar.
                </AlertDescription>
              </Alert>
            )}
            {view === "lista" && <PendencyTable people={leaving} pendencies={pendencies} />}
            {view !== "nada" && (
              <div className="flex items-start gap-2">
                <Checkbox
                  id="leave-aware"
                  checked={aware}
                  onCheckedChange={(checked) => setAware(checked === true)}
                  className="mt-0.5"
                />
                <Label htmlFor="leave-aware" className="leading-snug">
                  {view === "lista"
                    ? "Ciente: as pendências continuam em Mensalidades e Devedores depois do desligamento."
                    : "Ciente: conferi (ou vou conferir) com a tesouraria."}
                </Label>
              </div>
            )}
          </WizardPanel>
          <WizardFooter
            back={
              <Button type="button" variant="ghost" size="lg" onClick={() => setStep("dados")}>
                Voltar
              </Button>
            }
          >
            <Button type="submit" size="lg" disabled={view !== "nada" && !aware}>
              Continuar
            </Button>
          </WizardFooter>
        </form>
      )}

      {step === "confirmar" && (
        <ActionForm action={action} result={state} className="contents">
          {leaving.map((p) => (
            <input key={p.id} type="hidden" name="associateId" value={p.id} />
          ))}
          <input type="hidden" name="date" value={day} />
          <input type="hidden" name="reason" value={reason} />
          <WizardPanel title="Confirmar o desligamento">
            <dl className="m-0 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">Quem</dt>
              <dd className="m-0 font-semibold">{names(leaving)}</dd>
              <dt className="text-muted-foreground">Data</dt>
              <dd className="m-0 num">{dateBR(day)}</dd>
              <dt className="text-muted-foreground">Motivo</dt>
              <dd className="m-0">{reason.trim() || "—"}</dd>
              <dt className="text-muted-foreground">Acessos</dt>
              <dd className="m-0">
                {preview.length
                  ? `${plural(preview.length, "acesso fica", "acessos ficam")} “a remover”; o próximo passo guia a remoção.`
                  : "Nenhum acesso a remover."}
              </dd>
            </dl>
          </WizardPanel>
          <WizardFooter
            back={
              <Button type="button" variant="ghost" size="lg" onClick={() => setStep("pendencias")}>
                Voltar
              </Button>
            }
          >
            <Button type="submit" variant="destructive" size="lg" disabled={leavingNow}>
              {leavingNow ? "Desligando…" : leaving.length === 1 ? "Desligar" : `Desligar ${leaving.length}`}
            </Button>
          </WizardFooter>
        </ActionForm>
      )}

      {step === "remover" && <RemoveAccesses groups={groups} canRemove={canRemove} onDone={() => setStep("resumo")} />}

      {step === "resumo" && <Summary people={people} groups={groups} leftNow={leftNow} />}
    </div>
  );
}

/** O que vai ficar "a remover" (antes de desligar), por pessoa. */
function AccessPreview({ groups, count }: { groups: RemovalGroup[]; count: number }) {
  const list = groups.filter((g) => g.tasks.some((t) => t.state === "vai_remover"));
  return (
    <div className="grid gap-1.5 text-sm">
      <p className="m-0 font-medium">
        {count
          ? `Ao desligar, ${plural(count, "acesso fica", "acessos ficam")} “a remover”:`
          : "Nenhum acesso a remover."}
      </p>
      {list.length > 0 && (
        <ul className="m-0 grid gap-1 pl-5 text-muted-foreground">
          {list.map((g) => (
            <li key={g.key}>
              <span className="text-foreground">{personLabel(g)}</span>:{" "}
              {g.tasks
                .filter((t) => t.state === "vai_remover")
                .map((t) => t.item.name)
                .join(", ")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const personLabel = (group: RemovalGroup) =>
  group.relation
    ? `${upperCaseName(group.name)} (${group.relation.kinship.toLowerCase()} de ${names(group.relation.of.map((name) => ({ name })))})`
    : upperCaseName(group.name);

function PendencyTable({ people, pendencies }: { people: LeavePerson[]; pendencies: LeavePendency[] }) {
  const list = people.flatMap((p) => {
    const pendency = pendencies.find((x) => x.associateId === p.id);
    return pendency && (pendency.overdueMonths > 0 || pendency.openDebtCents > 0) ? [{ person: p, pendency }] : [];
  });
  return (
    <div className="grid gap-2">
      <ul className="m-0 grid list-none gap-0 overflow-hidden rounded-md border p-0">
        {list.map(({ person, pendency }) => (
          <li key={person.id} className="grid gap-0.5 border-t px-3 py-2.5 first:border-t-0">
            <span className="text-sm font-medium">{upperCaseName(person.name)}</span>
            <span className="text-xs text-destructive">
              {[
                pendency.overdueMonths > 0 &&
                  `${plural(pendency.overdueMonths, "mensalidade atrasada", "mensalidades atrasadas")} no ano`,
                pendency.openDebtCents > 0 && `${formatCents(pendency.openDebtCents)} em aberto em Devedores`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <Link href="/financeiro/mensalidades/controle">Abrir Mensalidades</Link>
        <Link href="/financeiro/mensalidades/devedores">Abrir Devedores</Link>
      </p>
    </div>
  );
}

/** Um acesso por linha: instrução do item e "Removido", gravado na hora (volta a "a remover" ao desmarcar). */
function RemoveAccesses({
  groups,
  canRemove,
  onDone,
}: {
  groups: RemovalGroup[];
  canRemove: boolean;
  onDone: () => void;
}) {
  // marcação otimista por pessoa + item, até o servidor devolver a tela nova
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const shown = groups.map((g) => ({
    ...g,
    tasks: g.tasks.map((t) => {
      const mark = marks[`${g.key}:${t.item.id}`];
      return mark === undefined ? t : { ...t, state: mark ? ("removido" as const) : ("a_remover" as const) };
    }),
  }));
  const progress = removalProgress(shown);

  const toggle = (group: RemovalGroup, task: RemovalGroup["tasks"][number], removed: boolean) => {
    const key = `${group.key}:${task.item.id}`;
    setMarks((current) => ({ ...current, [key]: removed }));
    setSaving(key);
    startTransition(async () => {
      const result = await setAccessRemoved({
        personId: group.person.id,
        relative: group.person.relative,
        itemId: task.item.id,
        removed,
        since: task.state === "a_remover" ? task.statusDate : null,
        note: task.note,
      });
      setSaving((current) => (current === key ? null : current));
      if (result.error) {
        toast.error(result.error);
        setMarks((current) => {
          const next = { ...current };
          delete next[key];
          return next;
        });
      }
    });
  };

  return (
    <>
      <WizardPanel
        title="Remover acessos"
        description={
          canRemove
            ? "Tire cada acesso (grupo, sistema, e-mail) e marque “Removido”. O que ficar para depois continua “a remover” no Controle de dados e no perfil."
            : "Só o Editor do Associados marca os acessos removidos. Avise quem cuida de cada um; eles continuam “a remover” no Controle de dados."
        }
      >
        {progress.total > 0 ? (
          <div className="grid gap-1.5">
            <p className="m-0 text-sm" aria-live="polite">
              <strong className="num font-semibold">
                {progress.done} de {progress.total}
              </strong>{" "}
              {progress.total === 1 ? "acesso removido" : "acessos removidos"}
            </p>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div
                className="h-full rounded-full bg-success transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${(progress.done / progress.total) * 100}%` }}
              />
            </div>
          </div>
        ) : (
          <p className="m-0 flex items-center gap-2 text-sm">
            <IconCheck className="size-4 text-success" aria-hidden /> Nenhum acesso a remover.
          </p>
        )}
        {shown.map((group) => (
          <section key={group.key} className="grid gap-2" aria-label={personLabel(group)}>
            <h3 className="m-0 text-sm font-semibold">{personLabel(group)}</h3>
            <ul className="m-0 grid list-none gap-0 overflow-hidden rounded-md border p-0">
              {group.tasks.map((task) => {
                const removed = task.state === "removido";
                const key = `${group.key}:${task.item.id}`;
                return (
                  <li
                    key={task.item.id}
                    className={cn(
                      "flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t px-3 py-2.5 first:border-t-0",
                      removed && "bg-success-soft",
                    )}
                  >
                    <div className="grid min-w-0 flex-1 basis-56 gap-0.5">
                      <span className={cn("text-sm font-medium", removed && "text-muted-foreground line-through")}>
                        {task.item.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {directorateLabels[task.item.directorate]}
                        {task.item.removal_hint && ` · ${task.item.removal_hint}`}
                      </span>
                      {task.item.removal_url && (
                        <a
                          href={task.item.removal_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex w-fit items-center gap-1 text-xs"
                        >
                          Abrir <IconExternalLink className="size-3.5" aria-hidden />
                          <span className="sr-only">(nova aba)</span>
                        </a>
                      )}
                    </div>
                    {canRemove ? (
                      <Toggle
                        variant="outline"
                        size="lg"
                        pressed={removed}
                        onPressedChange={(pressed) => toggle(group, task, pressed)}
                        aria-label={`${task.item.name} de ${upperCaseName(group.name)}: removido`}
                        className="aria-pressed:border-success aria-pressed:bg-success aria-pressed:text-success-foreground aria-pressed:hover:bg-success/90 aria-pressed:hover:text-success-foreground"
                      >
                        <IconCheck data-icon="inline-start" aria-hidden />
                        {saving === key ? "Salvando…" : removed ? "Removido" : "Marcar removido"}
                      </Toggle>
                    ) : (
                      <span className="text-xs font-semibold text-muted-foreground">
                        {removed ? "Removido" : "A remover"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </WizardPanel>
      <WizardFooter>
        <Button type="button" size="lg" onClick={onDone} data-ctrl-enter>
          {progress.pending ? "Deixar o resto para depois" : "Concluir"}
        </Button>
      </WizardFooter>
    </>
  );
}

function Summary({
  people,
  groups,
  leftNow,
}: {
  people: LeavePerson[];
  groups: RemovalGroup[];
  leftNow: { count: number; day: string } | null;
}) {
  const progress = removalProgress(groups);
  const single = people.length === 1 ? people[0]! : null;
  return (
    <>
      <WizardPanel title={progress.pending ? "Desligamento com acessos a remover" : "Desligamento concluído"}>
        <ul className="m-0 grid gap-1.5 pl-5 text-sm">
          {leftNow && (
            <li>
              {leftNow.count === 1 ? "Desligado" : `${leftNow.count} desligados`} em{" "}
              <span className="num">{dateBR(leftNow.day)}</span>.
            </li>
          )}
          <li>
            {progress.total
              ? `${progress.done} de ${progress.total} ${progress.total === 1 ? "acesso removido" : "acessos removidos"}.`
              : "Nenhum acesso a remover."}
          </li>
          {progress.pending > 0 && (
            <li>
              {plural(progress.pending, "acesso continua", "acessos continuam")} “a remover”: retome pelo aviso no
              perfil ou na lista de Associados.
            </li>
          )}
        </ul>
      </WizardPanel>
      <WizardFooter>
        {single ? (
          <Link href={`/associados/${single.id}`} className={buttonVariants({ size: "lg" })}>
            Voltar ao perfil
          </Link>
        ) : (
          <Link href="/associados" className={buttonVariants({ size: "lg" })}>
            Voltar aos Associados
          </Link>
        )}
        <Link href="/associados/controle" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Controle de dados
        </Link>
      </WizardFooter>
    </>
  );
}
