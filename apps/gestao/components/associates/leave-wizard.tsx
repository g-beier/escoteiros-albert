"use client";

import { useActionState, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import {
  IconCheck,
  IconCircleCheckFilled,
  IconCircleDashed,
  IconExternalLink,
  IconInfoCircle,
} from "@tabler/icons-react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Alert, AlertDescription } from "@geas/ui/components/alert";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { Textarea } from "@geas/ui/components/textarea";
import { Toggle } from "@geas/ui/components/toggle";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { WizardFooter, WizardPanel, WizardSteps } from "@geas/ui/components/wizard";
import { upperCaseName } from "@geas/ui/lib/text";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { useLastList } from "@/components/shell/last-list";
import {
  leaveAssociates,
  setAccessesRemoved,
  type AccessMark,
} from "@/app/(associados)/associados/desligamento/actions";
import {
  pendencyView,
  removalByItem,
  removalProgress,
  type LeavePendency,
  type LeavePerson,
  type RemovalGroup,
  type RemovalItem,
  type RemovalRow,
} from "@/lib/associates/leaving";
import { dateBR, formatCents } from "@/lib/format";

type Step = "dados" | "pendencias" | "confirmar" | "remover";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** "Ana", "Ana ou Bia", "Ana, Bia ou Caio". */
const orList = (names: readonly string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ou ${names.at(-1)}`;

const REASON_MAX = 120;
/** Motivos comuns: preenchem o campo, que continua livre. */
const REASONS = ["Mudou de cidade", "Idade-limite", "Desistiu", "Foi para outro grupo"] as const;

/**
 * Assistente de desligamento: data e motivo → pendências no Financeiro ("Ciente"; o passo some quando quem desliga
 * lê o Financeiro e não há pendência) → confirmar (grava a saída; o banco abre os "a remover") → remover acessos, por
 * acesso ou por pessoa, com a instrução de cada item. Retomável: com todos já desligados, abre em "Remover acessos".
 */
export function LeaveWizard({
  people,
  groups,
  pendencies,
  canReadFinance,
  canRemove,
  canSeeControls,
  financeContacts,
  removers,
  today,
}: {
  people: LeavePerson[];
  groups: RemovalGroup[];
  pendencies: LeavePendency[];
  canReadFinance: boolean;
  canRemove: boolean;
  /** Sem `controle:ver`, o banco não mostra os acessos: a tela diz isso em vez de "nenhum". */
  canSeeControls: boolean;
  /** Quem vê quem deve: a quem perguntar quando quem desliga não vê o Financeiro. */
  financeContacts: string[];
  /** Quem tem `controle:editar`: marca os acessos removidos. */
  removers: string[];
  today: string;
}) {
  const leaving = people.filter((p) => p.active);
  // fixo na abertura: depois de desligar, o servidor não manda mais pendências e os passos não podem mudar
  const [view] = useState(() => pendencyView(canReadFinance, pendencies));
  const steps = [
    { id: "dados", label: "Data e motivo" },
    ...(view === "nada" ? [] : [{ id: "pendencias", label: "Financeiro" }]),
    { id: "confirmar", label: "Confirmar" },
    { id: "remover", label: "Remover acessos" },
  ];
  const [step, setStep] = useState<Step>(leaving.length ? "dados" : "remover");
  // depois da primeira troca, cada passo novo recebe o foco no título
  const [moved, setMoved] = useState(false);
  const go = (next: Step) => {
    setStep(next);
    setMoved(true);
  };
  const [day, setDay] = useState(today);
  const [reason, setReason] = useState("");
  const [aware, setAware] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);
  // desligou nesta visita: o passo de remoção diz a data
  const [leftNow, setLeftNow] = useState<{ count: number; day: string } | null>(null);
  const minDay = leaving.reduce<string | undefined>(
    (latest, p) => (p.enteredOn && (!latest || p.enteredOn > latest) ? p.enteredOn : latest),
    undefined,
  );
  const list = useLastList("associados");
  const backHref = people.length === 1 ? `/associados/${people[0]!.id}` : list;

  const [state, action, leavingNow] = useActionState(async (previous: ActionResult, data: FormData) => {
    const result = await leaveAssociates(previous, data);
    if (result.field === "date") {
      setDateError(result.error ?? null);
      go("dados");
    } else if (!result.error) {
      setLeftNow({ count: leaving.length, day });
      go("remover");
    }
    return result;
  }, {});
  useActionToast(state);

  return (
    <div className="grid gap-5">
      <WizardSteps steps={steps} current={step} label="Passos do desligamento" />

      {step === "dados" && (
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            go(view === "nada" ? "confirmar" : "pendencias");
          }}
        >
          <WizardPanel
            focusTitle={moved}
            title={
              leaving.length === 1
                ? `Desligar ${upperCaseName(leaving[0]!.name)}`
                : `Desligar ${leaving.length} associados`
            }
            description="Sai do efetivo a partir da data. O histórico fica; reingressar abre um novo período."
          >
            {leaving.length > 1 && <PeopleList people={leaving} />}
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <div className="grid content-start gap-1.5">
                <Label htmlFor="leave-date">Data do desligamento</Label>
                <Input
                  id="leave-date"
                  type="date"
                  required
                  min={minDay}
                  max={today}
                  value={day}
                  onChange={(event) => {
                    setDay(event.target.value);
                    setDateError(null);
                  }}
                  aria-invalid={dateError ? true : undefined}
                  aria-describedby={dateError ? "leave-date-error" : undefined}
                  className="num"
                />
                {dateError && (
                  <p id="leave-date-error" className="m-0 text-xs text-destructive">
                    {dateError}
                  </p>
                )}
              </div>
              <div className="grid content-start gap-1.5 sm:col-span-2">
                <Label htmlFor="leave-reason">Motivo (opcional)</Label>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Motivos comuns">
                  {REASONS.map((text) => (
                    <Button
                      key={text}
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-pressed={reason === text}
                      onClick={() => setReason(text)}
                      className="aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                    >
                      {text}
                    </Button>
                  ))}
                </div>
                <Textarea
                  id="leave-reason"
                  maxLength={REASON_MAX}
                  rows={2}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Ex.: mudou de cidade"
                  aria-describedby="leave-reason-count"
                />
                <p id="leave-reason-count" className="m-0 justify-self-end num text-[11px] text-muted-foreground">
                  {reason.length}/{REASON_MAX}
                </p>
              </div>
            </div>
            <AccessPreview groups={groups} canSee={canSeeControls} />
            {people.length > leaving.length && (
              <p className="m-0 text-xs text-muted-foreground">
                {people
                  .filter((p) => !p.active)
                  .map((p) => upperCaseName(p.name))
                  .join(", ")}{" "}
                {people.length - leaving.length === 1 ? "já saiu" : "já saíram"} do grupo: só os acessos entram no
                assistente.
              </p>
            )}
          </WizardPanel>
          <WizardFooter
            back={
              <Link href={backHref} className={buttonVariants({ variant: "ghost", size: "lg" })}>
                Cancelar
              </Link>
            }
          >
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
            if (aware) go("confirmar");
          }}
        >
          <WizardPanel
            focusTitle={moved}
            title="Pendências no Financeiro"
            description="Mensalidades atrasadas no ano e saldo em aberto em Devedores. O desligamento não as apaga: continuam no Financeiro."
          >
            {view === "sem_acesso" && (
              <Alert>
                <IconInfoCircle aria-hidden />
                <AlertDescription>
                  Você não vê o Financeiro.{" "}
                  {financeContacts.length
                    ? `Pergunte a ${orList(financeContacts)} (Financeiro)`
                    : "Pergunte à tesouraria"}{" "}
                  se há mensalidades atrasadas ou dívidas em aberto.
                </AlertDescription>
              </Alert>
            )}
            {view === "lista" && <PendencyList people={leaving} pendencies={pendencies} />}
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
                  : `Ciente: vou conferir com ${financeContacts.length ? orList(financeContacts) : "a tesouraria"}.`}
              </Label>
            </div>
          </WizardPanel>
          <WizardFooter
            back={
              <Button type="button" variant="ghost" size="lg" onClick={() => go("dados")}>
                Voltar
              </Button>
            }
          >
            <Button type="submit" size="lg" disabled={!aware}>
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
          <WizardPanel focusTitle={moved} title="Confirmar o desligamento">
            <Confirmation
              canSeeControls={canSeeControls}
              leaving={leaving}
              groups={groups}
              day={day}
              reason={reason}
              view={view}
              pendencies={pendencies}
              financeContacts={financeContacts}
            />
          </WizardPanel>
          <WizardFooter
            back={
              <Button
                type="button"
                variant="ghost"
                size="lg"
                onClick={() => go(view === "nada" ? "dados" : "pendencias")}
              >
                Voltar
              </Button>
            }
          >
            <Button type="submit" variant="destructive-solid" size="lg" disabled={leavingNow}>
              {leavingNow ? "Desligando…" : leaving.length === 1 ? "Desligar" : `Desligar ${leaving.length}`}
            </Button>
          </WizardFooter>
        </ActionForm>
      )}

      {step === "remover" && (
        <RemoveAccesses
          canSeeControls={canSeeControls}
          groups={groups}
          canRemove={canRemove}
          removers={removers}
          leftNow={leftNow}
          focusTitle={moved}
          backHref={backHref}
          single={people.length === 1}
        />
      )}
    </div>
  );
}

/** Nomes de uma seleção, um por linha; depois de cinco, "e mais N" abre o resto. */
function PeopleList({ people }: { people: readonly { id: string; name: string }[] }) {
  const first = people.slice(0, 5);
  const rest = people.slice(5);
  const item = (p: { id: string; name: string }) => <li key={p.id}>{upperCaseName(p.name)}</li>;
  return (
    <div className="grid gap-1 text-sm">
      <ul className="m-0 grid list-disc gap-0.5 pl-5 marker:text-muted-foreground">{first.map(item)}</ul>
      {rest.length > 0 && (
        <details className="pl-5">
          <summary className="cursor-pointer text-xs text-muted-foreground">e mais {rest.length}</summary>
          <ul className="m-0 mt-0.5 grid list-disc gap-0.5 pl-5 marker:text-muted-foreground">{rest.map(item)}</ul>
        </details>
      )}
    </div>
  );
}

const personLabel = (group: RemovalGroup) =>
  group.relation
    ? `${upperCaseName(group.name)} (${group.relation.kinship.toLowerCase()} de ${group.relation.of.map(upperCaseName).join(", ")})`
    : upperCaseName(group.name);

const HIDDEN_ACCESSES = "Você não vê o Controle de dados. O que houver a remover fica lá, com quem cuida dele.";

const willRemove = (group: RemovalGroup) => group.tasks.filter((t) => t.state === "vai_remover");

/** O que passa a "A remover" no Controle de dados ao desligar, por pessoa; responsáveis que saem junto marcados. */
function AccessPreview({ groups, canSee }: { groups: RemovalGroup[]; canSee: boolean }) {
  const list = groups.filter((g) => willRemove(g).length);
  const count = list.reduce((sum, g) => sum + willRemove(g).length, 0);
  const relatives = list.filter((g) => g.relation);
  return (
    <div className="grid gap-1.5 text-sm">
      <p className="m-0 font-medium">
        {count
          ? `Ao desligar, ${plural(count, "acesso passa", "acessos passam")} a “A remover” no Controle de dados:`
          : canSee
            ? "Nenhum acesso a remover."
            : HIDDEN_ACCESSES}
      </p>
      {list.length > 0 && (
        <ul className="m-0 grid list-disc gap-1 pl-5 text-muted-foreground marker:text-muted-foreground">
          {list.map((g) => (
            <li key={g.key}>
              <span className="text-foreground">{personLabel(g)}</span>:{" "}
              {willRemove(g)
                .map((t) => t.item.name)
                .join(", ")}
            </li>
          ))}
        </ul>
      )}
      {relatives.length > 0 && (
        <p className="m-0 text-xs text-muted-foreground">
          {relatives.length === 1 ? "O responsável sai junto" : "Os responsáveis saem junto"}: não acompanham outro
          jovem do grupo.
        </p>
      )}
    </div>
  );
}

function pendencyText(pendency: LeavePendency) {
  return [
    pendency.overdueMonths > 0 &&
      `${plural(pendency.overdueMonths, "mensalidade atrasada", "mensalidades atrasadas")} no ano`,
    pendency.openDebtCents > 0 && `${formatCents(pendency.openDebtCents)} em aberto em Devedores`,
  ]
    .filter(Boolean)
    .join(" · ");
}

const withPendency = (people: readonly LeavePerson[], pendencies: readonly LeavePendency[]) =>
  people.flatMap((p) => {
    const pendency = pendencies.find((x) => x.associateId === p.id);
    return pendency && (pendency.overdueMonths > 0 || pendency.openDebtCents > 0) ? [{ person: p, pendency }] : [];
  });

function PendencyList({ people, pendencies }: { people: LeavePerson[]; pendencies: LeavePendency[] }) {
  return (
    <div className="grid gap-2">
      <ul className="m-0 grid list-none divide-y p-0">
        {withPendency(people, pendencies).map(({ person, pendency }) => (
          <li key={person.id} className="grid gap-0.5 py-2 first:pt-0">
            <span className="text-sm font-medium">{upperCaseName(person.name)}</span>
            <span className="text-xs text-destructive">{pendencyText(pendency)}</span>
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

/** Tudo o que o "Desligar" faz, antes de gravar: quem, quando, quem sai junto, os acessos e o Financeiro visto. */
function Confirmation({
  canSeeControls,
  leaving,
  groups,
  day,
  reason,
  view,
  pendencies,
  financeContacts,
}: {
  canSeeControls: boolean;
  leaving: LeavePerson[];
  groups: RemovalGroup[];
  day: string;
  reason: string;
  view: ReturnType<typeof pendencyView>;
  pendencies: LeavePendency[];
  financeContacts: string[];
}) {
  const accesses = groups.filter((g) => willRemove(g).length);
  const relatives = accesses.filter((g) => g.relation);
  const owing = withPendency(leaving, pendencies);
  return (
    <dl className="m-0 grid gap-x-4 gap-y-2.5 text-sm sm:grid-cols-[8rem_1fr]">
      <dt className="text-muted-foreground">{leaving.length === 1 ? "Quem" : `Quem (${leaving.length})`}</dt>
      <dd className="m-0 font-semibold">
        {leaving.length === 1 ? upperCaseName(leaving[0]!.name) : <PeopleList people={leaving} />}
      </dd>
      <dt className="text-muted-foreground">Data</dt>
      <dd className="m-0 num">{dateBR(day)}</dd>
      <dt className="text-muted-foreground">Motivo</dt>
      <dd className="m-0">{reason.trim() || "—"}</dd>
      {relatives.length > 0 && (
        <>
          <dt className="text-muted-foreground">Saem junto</dt>
          <dd className="m-0">
            <ul className="m-0 grid list-none gap-0.5 p-0">
              {relatives.map((g) => (
                <li key={g.key}>{personLabel(g)}</li>
              ))}
            </ul>
          </dd>
        </>
      )}
      <dt className="text-muted-foreground">Acessos a remover</dt>
      <dd className="m-0">
        {accesses.length ? (
          <ul className="m-0 grid list-none gap-0.5 p-0">
            {accesses.map((g) => (
              <li key={g.key}>
                <span className="font-medium">{upperCaseName(g.name)}</span>:{" "}
                {willRemove(g)
                  .map((t) => t.item.name)
                  .join(", ")}
              </li>
            ))}
          </ul>
        ) : canSeeControls ? (
          "Nenhum."
        ) : (
          HIDDEN_ACCESSES
        )}
      </dd>
      <dt className="text-muted-foreground">Financeiro</dt>
      <dd className="m-0">
        {view === "nada" && (
          <span className="inline-flex items-center gap-1.5">
            <IconCheck className="size-4 text-success" aria-hidden /> Nenhuma pendência.
          </span>
        )}
        {view === "sem_acesso" &&
          `Conferir com ${financeContacts.length ? orList(financeContacts) : "a tesouraria"} (ciente).`}
        {view === "lista" && (
          <ul className="m-0 grid list-none gap-0.5 p-0">
            {owing.map(({ person, pendency }) => (
              <li key={person.id}>
                {leaving.length > 1 && <span className="font-medium">{upperCaseName(person.name)}: </span>}
                {pendencyText(pendency)} (ciente).
              </li>
            ))}
          </ul>
        )}
      </dd>
    </dl>
  );
}

const rowKey = (row: RemovalRow) => `${row.group.key}:${row.task.item.id}`;

/**
 * O passo final: cada acesso a remover, por acesso (um grupo de WhatsApp, todas as pessoas) ou por pessoa, com a
 * instrução e o link do item. "Removido" grava na hora; desmarcar volta a "A remover" com a data do desligamento.
 */
function RemoveAccesses({
  canSeeControls,
  groups,
  canRemove,
  removers,
  leftNow,
  focusTitle,
  backHref,
  single,
}: {
  canSeeControls: boolean;
  groups: RemovalGroup[];
  canRemove: boolean;
  removers: string[];
  leftNow: { count: number; day: string } | null;
  focusTitle: boolean;
  backHref: string;
  single: boolean;
}) {
  // marcação otimista por pessoa + item, até o servidor devolver a tela nova
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [, startTransition] = useTransition();
  const [mode, setMode] = useState<"acesso" | "pessoa">("acesso");
  const shown = groups.map((g) => ({
    ...g,
    tasks: g.tasks.map((t) => {
      const mark = marks[`${g.key}:${t.item.id}`];
      // a data do "removido" vem do servidor; até lá, sem data
      return mark === undefined
        ? t
        : { ...t, state: mark ? ("removido" as const) : ("a_remover" as const), statusDate: mark ? null : g.leftOn };
    }),
  }));
  const progress = removalProgress(shown);
  const byItem = removalByItem(shown);
  const choose = groups.length > 1;

  const mark = (rows: RemovalRow[], removed: boolean) => {
    const keys = rows.map(rowKey);
    setMarks((current) => ({ ...current, ...Object.fromEntries(keys.map((key) => [key, removed])) }));
    setSaving((current) => new Set([...current, ...keys]));
    const payload: AccessMark[] = rows.map(({ group, task }) => ({
      personId: group.person.id,
      relative: group.person.relative,
      itemId: task.item.id,
      since: group.leftOn ?? (task.state === "a_remover" ? task.statusDate : null),
      note: task.note,
    }));
    startTransition(async () => {
      const result = await setAccessesRemoved(payload, removed);
      setSaving((current) => new Set([...current].filter((key) => !keys.includes(key))));
      if (result.error) {
        toast.error(result.error);
        setMarks((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key))));
      }
    });
  };

  const row = (r: RemovalRow, label: ReactNode, context: string) => (
    <AccessRow
      key={rowKey(r)}
      row={r}
      label={label}
      context={context}
      canRemove={canRemove}
      saving={saving.has(rowKey(r))}
      onMark={(removed) => mark([r], removed)}
    />
  );

  return (
    <>
      <WizardPanel
        focusTitle={focusTitle}
        title={canRemove ? "Remover acessos" : "Acessos a remover"}
        description={
          canRemove
            ? "Tire cada acesso e marque “Removido”. Pode parar quando quiser: o que faltar continua “A remover” no Controle de dados, com aviso no perfil e na lista."
            : `Quem edita o Controle de dados marca os acessos removidos${removers.length ? ` (${orList(removers)})` : ""}. Avise quem cuida de cada um; até lá eles continuam “A remover” no Controle de dados.`
        }
      >
        {leftNow && (
          <div className="grid gap-0.5">
            <p className="m-0 flex items-center gap-2 text-sm font-medium">
              <IconCircleCheckFilled className="size-4 shrink-0 text-success" aria-hidden />
              <span>
                Desligamento registrado em <span className="num">{dateBR(leftNow.day)}</span>
                {leftNow.count > 1 && ` (${leftNow.count} pessoas)`}.
              </span>
            </p>
            <p className="m-0 pl-6 text-xs text-muted-foreground">
              Foi engano? Use “Reingressar” no perfil com a mesma data e volte os acessos à mão no Controle de dados.
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="m-0 text-sm" aria-live="polite">
            {progress.total === 0 ? (
              canSeeControls ? (
                "Nenhum acesso a remover."
              ) : (
                HIDDEN_ACCESSES
              )
            ) : progress.pending === 0 ? (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <IconCheck className="size-4 text-success" aria-hidden /> Todos os acessos removidos.
              </span>
            ) : (
              <>
                <strong className="num font-semibold">
                  {progress.done} de {progress.total}
                </strong>{" "}
                {progress.total === 1 ? "acesso removido" : "acessos removidos"}
              </>
            )}
            {saving.size > 0 && <span className="text-muted-foreground"> · Salvando…</span>}
          </p>
          {choose && (
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={0}
              aria-label="Organizar"
              value={[mode]}
              onValueChange={(next) => next[0] && setMode(next[0] as typeof mode)}
            >
              <ToggleGroupItem value="acesso">Por acesso</ToggleGroupItem>
              <ToggleGroupItem value="pessoa">Por pessoa</ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>

        {mode === "acesso" || !choose
          ? byItem.map(({ item, rows }) => {
              const pending = rows.filter((r) => r.task.state === "a_remover");
              return (
                <section key={item.id} className="grid gap-2" aria-label={item.name}>
                  <ItemHeader item={item}>
                    {canRemove && pending.length > 1 && (
                      <Button type="button" variant="outline" size="sm" onClick={() => mark(pending, true)}>
                        <IconCheck data-icon="inline-start" aria-hidden /> Marcar todos removidos
                      </Button>
                    )}
                  </ItemHeader>
                  <ul className="m-0 grid list-none divide-y rounded-md border p-0">
                    {rows.map((r) => row(r, personLabel(r.group), `${item.name} de ${upperCaseName(r.group.name)}`))}
                  </ul>
                </section>
              );
            })
          : shown.map((group) => (
              <section key={group.key} className="grid gap-2" aria-label={personLabel(group)}>
                <h3 className="m-0 text-sm font-semibold">{personLabel(group)}</h3>
                <ul className="m-0 grid list-none divide-y rounded-md border p-0">
                  {group.tasks.map((task) =>
                    row(
                      { group, task },
                      <ItemHeader item={task.item} compact />,
                      `${task.item.name} de ${upperCaseName(group.name)}`,
                    ),
                  )}
                </ul>
              </section>
            ))}
      </WizardPanel>
      <WizardFooter>
        <Link href={backHref} className={buttonVariants({ size: "lg" })}>
          {single ? "Voltar ao perfil" : "Voltar aos Associados"}
        </Link>
        <Link href="/associados/controle" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Controle de dados
        </Link>
      </WizardFooter>
    </>
  );
}

/** Nome do item, a instrução "Como remover" em texto normal e o link para abrir onde se remove. */
function ItemHeader({
  item,
  compact = false,
  children,
}: {
  item: RemovalItem;
  compact?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5", compact && "min-w-0")}>
      <div className="grid min-w-0 flex-1 basis-56 gap-0.5">
        {compact ? (
          <span className="text-sm font-medium">{item.name}</span>
        ) : (
          <h3 className="m-0 text-sm font-semibold">{item.name}</h3>
        )}
        {item.removal_hint && <p className="m-0 text-sm">{item.removal_hint}</p>}
      </div>
      {(item.removal_url || children) && (
        <div className="flex flex-wrap items-center gap-2">
          {item.removal_url && (
            <a
              href={item.removal_url}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Abrir <IconExternalLink data-icon="inline-end" aria-hidden />
              <span className="sr-only">{item.name} (nova aba)</span>
            </a>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

function AccessRow({
  row,
  label,
  context,
  canRemove,
  saving,
  onMark,
}: {
  row: RemovalRow;
  label: ReactNode;
  context: string;
  canRemove: boolean;
  saving: boolean;
  onMark: (removed: boolean) => void;
}) {
  const removed = row.task.state === "removido";
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      {removed ? (
        <IconCircleCheckFilled className="size-4 shrink-0 text-success" aria-label="Removido" />
      ) : (
        <IconCircleDashed className="size-4 shrink-0 text-muted-foreground" aria-label="A remover" />
      )}
      <div className="grid min-w-0 flex-1 gap-0.5 text-sm">
        {typeof label === "string" ? <span className="font-medium">{label}</span> : label}
        {removed && row.task.statusDate && (
          <span className="text-xs text-muted-foreground">
            Removido em <span className="num">{dateBR(row.task.statusDate)}</span>
          </span>
        )}
      </div>
      {canRemove ? (
        <Toggle
          variant="outline"
          size="lg"
          pressed={removed}
          onPressedChange={onMark}
          className="shrink-0 aria-pressed:border-success aria-pressed:bg-success aria-pressed:text-success-foreground aria-pressed:hover:bg-success/90 aria-pressed:hover:text-success-foreground"
        >
          <IconCheck data-icon="inline-start" aria-hidden />
          {saving ? "Salvando…" : removed ? "Removido" : "Marcar removido"}
          <span className="sr-only">: {context}</span>
        </Toggle>
      ) : (
        <span className="text-xs font-semibold text-muted-foreground">{removed ? "Removido" : "A remover"}</span>
      )}
    </li>
  );
}
