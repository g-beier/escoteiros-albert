"use client";

import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { IconAlertTriangle, IconInfoCircle, IconPrinter } from "@tabler/icons-react";
import { Alert, AlertDescription } from "@geas/ui/components/alert";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { WizardFooter, WizardPanel, WizardSteps } from "@geas/ui/components/wizard";
import { upperCaseName } from "@geas/ui/lib/text";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import {
  checkEnrollment,
  finishEnrollment,
  makeDefinitive,
  setEnrollmentFields,
} from "@/app/(associados)/associados/inscricao/actions";
import {
  enrollmentContext,
  enrollmentFlowLabels,
  enrollmentOriginLabels,
  enrollmentPending,
  enrollmentSteps,
  FINISH_STEP,
  markText,
  type EnrollmentCheck,
  type EnrollmentField,
  type EnrollmentStep,
  type EnrollmentStepId,
  type EnrollmentStepKey as StepKey,
} from "@/lib/associates/enrollment";
import type { Registration, ScoutBranch } from "@/lib/associates/model";
import { dateBR } from "@/lib/format";
import type { Enrollment } from "@/lib/server/associates/enrollment";
import { CheckList, CheckRow, SpeechNotes, StepBody, StepMeta } from "./parts";
import { RegistrationPayment, type EnrollmentFinance } from "./registration-payment";

export type EnrollmentPerson = {
  id: string;
  name: string;
  branch: ScoutBranch;
  birth_date: string | null;
  registration: Registration;
  provisional_due_on: string | null;
  section: string | null;
};

const FIELD_LABELS: Record<EnrollmentField, string> = {
  medical_due_on: "Devolução da ficha médica até",
  welcome_on: "Data da conversa de acolhida",
  board_approved_on: "Aprovada pela Diretoria em",
};

const toData = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
};

/**
 * Andamento de uma inscrição gravada (inscrição depois do cadastro, ou a efetivação do provisório): um passo por vez,
 * cada item salvo ao assinalar (quem e quando ficam), datas salvas ao mudar, e o último passo lista o que falta e
 * conclui. Os passos antes do cadastro aparecem feitos na barra.
 */
export function EnrollmentProgress({
  enrollment,
  person,
  today,
  initialStep,
  canEditControl,
  editors,
  finance,
  validity,
}: {
  enrollment: Enrollment;
  person: EnrollmentPerson;
  today: string;
  initialStep: StepKey | null;
  canEditControl: boolean;
  editors: string[];
  finance: EnrollmentFinance;
  /** "Validade do registro" no Controle de dados (nota "provisório" = ainda o prazo do provisório). */
  validity: { validUntil: string | null; provisional: boolean } | null;
}) {
  const ctx = enrollmentContext(enrollment, person, today);
  const steps = enrollmentSteps(ctx);
  const live = steps.filter((s) => !s.draft);
  const [marks, setMarks] = useState(enrollment.marks);
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(enrollment.marks).map(([key, mark]) => [key, mark.note ?? ""])),
  );
  // itens assinalados pelo servidor (ex.: o lançamento do pagamento do registro) entram na tela quando ela volta
  const [serverMarks, setServerMarks] = useState(enrollment.marks);
  if (serverMarks !== enrollment.marks) {
    setServerMarks(enrollment.marks);
    const added = Object.entries(enrollment.marks).filter(([key]) => !marks[key]);
    if (added.length) {
      setMarks((m) => ({ ...m, ...Object.fromEntries(added) }));
      setNotes((n) => ({ ...n, ...Object.fromEntries(added.map(([key, mark]) => [key, mark.note ?? ""])) }));
    }
  }
  const [fields, setFields] = useState<Record<EnrollmentField, string>>({
    medical_due_on: enrollment.medicalDueOn ?? "",
    welcome_on: enrollment.welcomeOn ?? "",
    board_approved_on: enrollment.boardApprovedOn ?? "",
  });
  const firstOpen: StepKey = live.find((s) => s.checks.some((c) => !enrollment.marks[c.key]))?.id ?? FINISH_STEP;
  const [step, setStep] = useState<StepKey>(
    initialStep && (initialStep === FINISH_STEP || live.some((s) => s.id === initialStep)) ? initialStep : firstOpen,
  );
  const [moved, setMoved] = useState(false);
  const [busy, startTransition] = useTransition();
  const finishing = step === FINISH_STEP;
  const index = finishing ? live.length : live.findIndex((s) => s.id === step);
  const current = live[Math.min(index, live.length - 1)]!;
  const go = (next: StepKey) => {
    setStep(next);
    setMoved(true);
    // o passo fica na URL: recarregar, voltar do Financeiro ou do perfil reabre aqui
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?passo=${next}`);
  };

  const run = (work: () => Promise<ActionResult>, onError?: () => void) =>
    startTransition(async () => {
      const result = await work();
      if (result.error) {
        toast.error(result.error);
        onError?.();
      } else if (result.success) toast.success(result.success);
    });

  const toggle = (check: EnrollmentCheck, done: boolean) => {
    const before = marks[check.key];
    setMarks((m) => {
      const next = { ...m };
      if (done) next[check.key] = { at: new Date().toISOString(), by: null, byLabel: null, note: notes[check.key] };
      else delete next[check.key];
      return next;
    });
    run(
      () =>
        checkEnrollment(
          {},
          toData({
            enrollmentId: enrollment.id,
            key: check.key,
            done: done ? "1" : "0",
            note: notes[check.key] ?? "",
          }),
        ),
      () =>
        setMarks((m) => {
          const next = { ...m };
          if (before) next[check.key] = before;
          else delete next[check.key];
          return next;
        }),
    );
  };
  const saveNote = (check: EnrollmentCheck) => {
    if (!marks[check.key] || (marks[check.key]!.note ?? "") === (notes[check.key] ?? "")) return;
    setMarks((m) => ({ ...m, [check.key]: { ...m[check.key]!, note: notes[check.key] } }));
    run(() =>
      checkEnrollment(
        {},
        toData({ enrollmentId: enrollment.id, key: check.key, done: "1", note: notes[check.key] ?? "" }),
      ),
    );
  };
  const saveField = (field: EnrollmentField, value: string) => {
    setFields((f) => ({ ...f, [field]: value }));
    if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    run(() => setEnrollmentFields({}, toData({ enrollmentId: enrollment.id, [field]: value })));
  };

  const fieldInput = (check: EnrollmentCheck) =>
    check.field ? (
      <div className="grid max-w-56 gap-1">
        <Label htmlFor={`field-${check.field}`} className="text-xs">
          {FIELD_LABELS[check.field]}
        </Label>
        <Input
          id={`field-${check.field}`}
          type="date"
          className="num"
          max={check.field === "board_approved_on" ? today : undefined}
          value={fields[check.field]}
          onChange={(event) => saveField(check.field!, event.target.value)}
        />
      </div>
    ) : null;

  const pending = enrollmentPending(ctx, marks, fields, today);
  const barSteps = [
    ...steps.map((s) => ({ id: s.id as string, label: s.label })),
    { id: FINISH_STEP, label: "Conclusão" },
  ];
  const follow = enrollment.flow === "inscricao" && enrollment.modality === "provisorio";
  const finish = () => run(() => finishEnrollment({}, toData({ enrollmentId: enrollment.id, outcome: "concluida" })));
  const provisional = person.registration === "provisorio";

  return (
    <div className="grid gap-5">
      <p className="m-0 text-sm text-muted-foreground">
        {enrollmentFlowLabels[enrollment.flow]} de{" "}
        <strong className="text-foreground">{upperCaseName(person.name)}</strong> ·{" "}
        {provisional ? "provisório" : "definitivo"}
        {provisional && person.provisional_due_on && (
          <span className={cn("num", person.provisional_due_on < today && "font-semibold text-destructive")}>
            {" "}
            até {dateBR(person.provisional_due_on)}
          </span>
        )}{" "}
        · {enrollmentOriginLabels[enrollment.origin].toLowerCase()} · aberta{" "}
        {enrollment.startedBy ? `por ${upperCaseName(enrollment.startedBy)} ` : ""}em{" "}
        {dateBR(enrollment.startedAt.slice(0, 10))}
      </p>
      <WizardSteps steps={barSteps} current={step} label={`Passos: ${enrollmentFlowLabels[enrollment.flow]}`} />

      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          if (finishing) finish();
          else go(live[index + 1]?.id ?? FINISH_STEP);
        }}
      >
        {finishing ? (
          <WizardPanel
            key={FINISH_STEP}
            focusTitle={moved}
            title="Conclusão"
            description="Confira o que ficou sem marcar antes de concluir."
          >
            <Finish
              follow={follow}
              pending={pending}
              steps={steps}
              live={live.map((s) => s.id)}
              onGo={go}
              today={today}
              row={(check) => (
                <CheckRow
                  idPrefix="conclusao"
                  check={check}
                  checked={!!marks[check.key]}
                  onCheckedChange={(done) => toggle(check, done)}
                  note={notes[check.key]}
                  onNoteChange={(value) => setNotes((n) => ({ ...n, [check.key]: value }))}
                  onNoteBlur={() => saveNote(check)}
                  meta={marks[check.key]?.byLabel ? markText(marks[check.key]!) : undefined}
                  extra={fieldInput(check)}
                />
              )}
            />
          </WizardPanel>
        ) : (
          <WizardPanel
            key={current.id}
            focusTitle={moved}
            title={current.title}
            description={<StepMeta pop={current.pop} roles={current.roles} />}
          >
            <StepBody
              speech={<SpeechNotes items={current.speech} />}
              checks={
                current.checks.length > 0 && (
                  <CheckList label="Assinalar">
                    {current.checks.map((check) => (
                      <CheckRow
                        key={check.key}
                        idPrefix="andamento"
                        check={check}
                        checked={!!marks[check.key]}
                        onCheckedChange={(done) => toggle(check, done)}
                        note={notes[check.key]}
                        onNoteChange={(value) => setNotes((n) => ({ ...n, [check.key]: value }))}
                        onNoteBlur={() => saveNote(check)}
                        meta={marks[check.key]?.byLabel ? markText(marks[check.key]!) : undefined}
                        extra={fieldInput(check)}
                      />
                    ))}
                  </CheckList>
                )
              }
            >
              <StepExtras
                step={current}
                enrollment={enrollment}
                person={person}
                today={today}
                finance={finance}
                validity={validity}
                busy={busy}
                run={run}
              />
              {!canEditControl && current.checks.some((c) => c.control) && (
                <p className="m-0 text-xs text-muted-foreground">
                  Quem atualiza o Controle de dados é {editors.length ? editors.join(", ") : "um Editor do Associados"};
                  aqui fica o registro do que foi feito.
                </p>
              )}
            </StepBody>
          </WizardPanel>
        )}
        <WizardFooter
          back={
            index > 0 ? (
              <Button type="button" variant="ghost" size="lg" onClick={() => go(live[index - 1]!.id)}>
                Voltar
              </Button>
            ) : (
              <Link href={`/associados/${person.id}`} className={buttonVariants({ variant: "ghost", size: "lg" })}>
                Ver o cadastro
              </Link>
            )
          }
        >
          {finishing ? (
            <>
              <Button type="submit" size="lg" disabled={busy}>
                {busy ? "Concluindo…" : follow ? "Concluir e abrir o registro definitivo" : "Concluir"}
              </Button>
              <Button type="button" variant="outline" size="lg" className="print:hidden" onClick={() => window.print()}>
                <IconPrinter aria-hidden /> Imprimir
              </Button>
            </>
          ) : (
            <Button type="submit" size="lg">
              {index === live.length - 1 ? "Revisar e concluir" : "Continuar"}
            </Button>
          )}
        </WizardFooter>
      </form>
    </div>
  );
}

/** O que cada passo mostra além dos itens: validade e links do Financeiro, efetivação, desistência. */
function StepExtras({
  step,
  enrollment,
  person,
  today,
  finance,
  validity,
  busy,
  run,
}: {
  step: EnrollmentStep;
  enrollment: Enrollment;
  person: EnrollmentPerson;
  today: string;
  finance: EnrollmentFinance;
  validity: { validUntil: string | null; provisional: boolean } | null;
  busy: boolean;
  run: (work: () => Promise<ActionResult>) => void;
}): ReactNode {
  // a renovação na UEB (despesa) grava a validade de 12 meses: continua no Financeiro, que volta para este passo
  const back = `/associados/inscricao/${enrollment.id}?passo=${step.id}`;
  const renewal = `/financeiro/lancamentos/novo?registro=${encodeURIComponent(person.id)}&voltar=${encodeURIComponent(back)}&direcao=saida`;

  if (step.id === "orientacao" || step.id === "pagamento")
    return (
      <div className="grid gap-3 text-sm">
        <RegistrationPayment
          enrollmentId={enrollment.id}
          checkKey={step.checks.find((c) => c.key === "pagamento" || c.key === "pagamento_orientado")?.key ?? null}
          finance={finance}
          today={today}
        />
        {step.id === "pagamento" && (
          <p className="m-0 text-muted-foreground">
            Validade do registro no Controle de dados:{" "}
            <strong className="num text-foreground">
              {validity?.validUntil ? dateBR(validity.validUntil) : "sem data"}
              {validity?.validUntil && validity.provisional ? " (prazo do provisório)" : ""}
            </strong>
            .{" "}
            {finance.canWrite && (
              <>
                A renovação na UEB, que grava 12 meses de validade, é lançada no Financeiro:{" "}
                <Link href={renewal} className="font-semibold text-primary underline-offset-2 hover:underline">
                  Registrar renovação na UEB
                </Link>
                .
              </>
            )}
          </p>
        )}
      </div>
    );

  if (step.id === "continuidade")
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Não vai continuar?</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={async () => {
            const ok = await confirmAction({
              title: "Registrar a desistência?",
              description:
                "O registro definitivo fica encerrado como desistência e o assistente de desligamento abre em seguida.",
              confirmLabel: "Registrar desistência",
              destructive: true,
            });
            if (ok) run(() => finishEnrollment({}, toData({ enrollmentId: enrollment.id, outcome: "desistencia" })));
          }}
        >
          Registrar desistência e desligar
        </Button>
      </div>
    );

  if (step.id === "admissao" && enrollment.flow === "efetivacao")
    return person.registration === "provisorio" ? (
      <div className="grid gap-2 text-sm">
        {validity?.provisional !== false && (
          <Alert>
            <IconAlertTriangle aria-hidden />
            <AlertDescription>
              A renovação ainda não foi lançada no Financeiro: ao tornar definitivo, a validade do registro fica vazia
              até o lançamento (passo Pagamento).
            </AlertDescription>
          </Alert>
        )}
        <span>
          <Button
            type="button"
            disabled={busy}
            onClick={async () => {
              const ok = await confirmAction({
                title: `Tornar definitivo o registro de ${upperCaseName(person.name)}?`,
                description: "O prazo do provisório sai do Controle de dados e o cadastro passa a definitivo.",
                confirmLabel: "Tornar definitivo",
              });
              if (ok) run(() => makeDefinitive({}, toData({ enrollmentId: enrollment.id })));
            }}
          >
            Tornar o registro definitivo
          </Button>
        </span>
      </div>
    ) : (
      <p className="m-0 text-sm text-success">Registro definitivo no cadastro.</p>
    );

  if (step.id === "comunicacao" && enrollment.flow === "inscricao" && person.provisional_due_on)
    return (
      <p className="m-0 text-sm">
        Informar à chefia: provisório até <strong className="num">{dateBR(person.provisional_due_on)}</strong>
        {person.section ? `, ${person.section}` : ""}. A etapa 2, o registro definitivo, abre quando esta inscrição for
        concluída.
      </p>
    );
  void today;
  return null;
}

function Finish({
  follow,
  pending,
  steps,
  live,
  onGo,
  today,
  row,
}: {
  follow: boolean;
  pending: ReturnType<typeof enrollmentPending>;
  /** Todos os passos, inclusive os de antes do cadastro (para o nome do grupo). */
  steps: EnrollmentStep[];
  /** Passos que ainda abrem (os de antes do cadastro não voltam: os itens deles se marcam aqui). */
  live: EnrollmentStepId[];
  onGo: (step: EnrollmentStepId) => void;
  today: string;
  row: (check: EnrollmentCheck) => ReactNode;
}) {
  // a lista é a da chegada ao passo: marcar aqui não some com a linha (dá para desmarcar)
  const [keys] = useState(() => new Set(pending.map((p) => p.key)));
  const open = new Set(pending.map((p) => p.key));
  const groups = steps
    .map((step) => ({ step, checks: step.checks.filter((c) => keys.has(c.key)) }))
    .filter((g) => g.checks.length > 0);
  const left = open.size;
  return (
    <StepBody
      speech={
        <section aria-label="Ao concluir" className="grid gap-2 rounded-md bg-muted/60 p-3 text-sm">
          <p className="m-0 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase">
            <IconInfoCircle className="size-4" aria-hidden />
            Ao concluir
          </p>
          <ul className="m-0 grid list-disc gap-1 pl-5 marker:text-muted-foreground">
            <li>Itens sem marcar ficam registrados como não feitos.</li>
            {follow && (
              <li>
                Abre a etapa 2, o <strong>registro definitivo</strong>: ficha médica, pagamento, aprovação e acolhida,
                antes de vencer o provisório.
              </li>
            )}
            <li>Para terminar depois, é só sair: a inscrição fica em Início › Inscrições em andamento.</li>
          </ul>
        </section>
      }
    >
      <p className="m-0 text-sm">
        {left === 0 ? (
          <strong>Tudo assinalado. Pode concluir.</strong>
        ) : (
          <>
            <strong className="num">
              {left} {left === 1 ? "item sem marcar" : "itens sem marcar"}
            </strong>
            <span className="text-muted-foreground">: marque aqui o que já foi feito, ou volte ao passo.</span>
          </>
        )}
      </p>
      {groups.length > 0 && (
        <div className="gap-x-8 md:columns-2">
          {groups.map(({ step, checks }) => (
            <section
              key={step.id}
              aria-labelledby={`pend-${step.id}`}
              className="mb-5 grid break-inside-avoid gap-1 border-t pt-2"
            >
              <header className="flex items-baseline justify-between gap-2">
                <h3 id={`pend-${step.id}`} className="m-0 text-sm font-semibold">
                  {step.label}
                </h3>
                {live.includes(step.id) && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
                    onClick={() => onGo(step.id)}
                  >
                    Ir ao passo
                  </button>
                )}
              </header>
              <CheckList label={`Sem marcar em ${step.label}`} hideLabel>
                {checks.map((check) => row(check))}
              </CheckList>
            </section>
          ))}
        </div>
      )}
      {pending.some((p) => p.overdue) && (
        <p className="m-0 text-sm font-semibold text-destructive">
          Prazo vencido:{" "}
          {pending
            .filter((p) => p.overdue)
            .map((p) => `${p.label} (até ${dateBR(p.due!)})`)
            .join("; ")}
          .
        </p>
      )}
      <p className="m-0 hidden text-xs print:block">Impresso em {dateBR(today)}.</p>
    </StepBody>
  );
}
