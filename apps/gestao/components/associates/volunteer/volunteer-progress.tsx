"use client";

import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { IconPrinter } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { DateInput } from "@geas/ui/components/date-input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { WizardFooter, WizardPanel, WizardSteps } from "@geas/ui/components/wizard";
import { upperCaseName } from "@geas/ui/lib/text";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import {
  checkVolunteer,
  finishVolunteer,
  setVolunteerFields,
  volunteerPayment,
} from "@/app/(associados)/associados/voluntarios/actions";
import { CheckList, CheckRow, SpeechNotes, StepBody, StepMeta } from "@/components/associates/enrollment/parts";
import { RegistrationPayment, type EnrollmentFinance } from "@/components/associates/enrollment/registration-payment";
import type { AssociateFunction } from "@/lib/associates/controls";
import { markText } from "@/lib/associates/enrollment";
import type { SectionItem } from "@/lib/associates/model";
import {
  enteredByDecision,
  missingLabels,
  resumeStep,
  VOLUNTEER_FINISH,
  VOLUNTEER_STEP_IDS,
  volunteerDue,
  volunteerOriginLabels,
  volunteerSteps,
  type VolunteerCheck,
  type VolunteerField,
  type VolunteerStep,
  type VolunteerStepKey,
} from "@/lib/associates/volunteer";
import { dateBR } from "@/lib/format";
import type { Volunteer } from "@/lib/server/associates/volunteer";
import { ENROLL_FORM, EnrollForm, TRIAL_FORM, TrialForm, type AdultOption } from "./volunteer-forms";

const FIELD_LABELS: Record<VolunteerField, string> = {
  medical_due_on: "Devolução das fichas até",
  board_approved_on: "Data da decisão (é a de ingresso)",
};

const toData = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
};

/**
 * Andamento do voluntário (POP 03): um passo por vez, cada item salvo ao assinalar. Os passos depois do Cadastro só
 * abrem com a pessoa no cadastro do grupo; os depois da Experiência, com ela registrada. O fim do ATV é do Controle.
 */
export function VolunteerWizard({
  volunteer,
  today,
  initialStep,
  canEditControl,
  editors,
  finance,
  adults,
  sections,
  functions,
  advisor,
}: {
  volunteer: Volunteer;
  today: string;
  initialStep: VolunteerStepKey | null;
  canEditControl: boolean;
  editors: string[];
  finance: EnrollmentFinance;
  adults: AdultOption[];
  sections: SectionItem[];
  functions: AssociateFunction[];
  /** APF no plano de formação; nulo = quem conduz não edita a Formação. */
  advisor: { id: string | null } | null;
}) {
  const steps = volunteerSteps(volunteer.origin);
  const reachable = (key: VolunteerStepKey) => {
    const at = key === VOLUNTEER_FINISH ? VOLUNTEER_STEP_IDS.length : VOLUNTEER_STEP_IDS.indexOf(key);
    const limit = !volunteer.enrolledOn ? "cadastro" : !volunteer.trialStart ? "experiencia" : null;
    return !limit || at <= VOLUNTEER_STEP_IDS.indexOf(limit);
  };

  const [marks, setMarks] = useState(volunteer.marks);
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(volunteer.marks).map(([key, mark]) => [key, mark.note ?? ""])),
  );
  // o servidor também assinala (pagamento, APF) e desmarca (nova experiência): a tela segue o que ele mudou
  const [serverMarks, setServerMarks] = useState(volunteer.marks);
  if (serverMarks !== volunteer.marks) {
    setServerMarks(volunteer.marks);
    const added = Object.entries(volunteer.marks).filter(([key]) => !serverMarks[key] && !marks[key]);
    const removed = Object.keys(serverMarks).filter((key) => !volunteer.marks[key] && marks[key]);
    if (added.length || removed.length) {
      setMarks((current) =>
        Object.fromEntries([...Object.entries(current).filter(([key]) => !removed.includes(key)), ...added]),
      );
      setNotes((current) => ({
        ...current,
        ...Object.fromEntries(added.map(([key, mark]) => [key, mark.note ?? ""])),
      }));
    }
  }
  const [fields, setFields] = useState<Record<VolunteerField, string>>({
    medical_due_on: volunteer.medicalDueOn ?? "",
    board_approved_on: volunteer.boardApprovedOn ?? "",
  });
  const [step, setStep] = useState<VolunteerStepKey>(() =>
    initialStep &&
    reachable(initialStep) &&
    (initialStep === VOLUNTEER_FINISH || steps.some((s) => s.id === initialStep))
      ? initialStep
      : resumeStep(volunteer, today),
  );
  const [moved, setMoved] = useState(false);
  const [pending, startTransition] = useTransition();
  const [saving, setSaving] = useState(false);
  const busy = pending || saving;
  const finishing = step === VOLUNTEER_FINISH;
  const index = finishing ? steps.length : steps.findIndex((s) => s.id === step);
  const current = steps[Math.min(index, steps.length - 1)]!;
  const next: VolunteerStepKey = index + 1 < steps.length ? steps[index + 1]!.id : VOLUNTEER_FINISH;
  const due = volunteerDue({ ...volunteer, marks }, today);

  const go = (to: VolunteerStepKey) => {
    setStep(to);
    setMoved(true);
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?passo=${to}`);
  };
  const run = (work: () => Promise<ActionResult>, onError?: () => void) =>
    startTransition(async () => {
      const result = await work();
      if (result.error) {
        toast.error(result.error);
        onError?.();
      } else if (result.success) toast.success(result.success);
    });
  const send = (entries: Record<string, string>) => toData({ volunteerId: volunteer.id, ...entries });

  const toggle = (check: VolunteerCheck, done: boolean) => {
    const before = marks[check.key];
    const put = (mark: typeof before | undefined) =>
      setMarks((m) => {
        const copy = { ...m };
        if (mark) copy[check.key] = mark;
        else delete copy[check.key];
        return copy;
      });
    put(done ? { at: new Date().toISOString(), by: null, byLabel: null, note: notes[check.key] } : undefined);
    run(
      () => checkVolunteer({}, send({ key: check.key, done: done ? "1" : "0", note: notes[check.key] ?? "" })),
      () => put(before),
    );
  };
  const saveNote = (check: VolunteerCheck) => {
    const note = notes[check.key] ?? "";
    if (!marks[check.key] || (marks[check.key]!.note ?? "") === note) return;
    setMarks((m) => ({ ...m, [check.key]: { ...m[check.key]!, note } }));
    run(() => checkVolunteer({}, send({ key: check.key, done: "1", note })));
  };
  const saveField = (field: VolunteerField, value: string) => {
    setFields((f) => ({ ...f, [field]: value }));
    if (value && !/^[12]\d{3}-\d{2}-\d{2}$/.test(value)) return;
    run(() => setVolunteerFields({}, send({ [field]: value })));
  };

  const row = (check: VolunteerCheck, idPrefix: string) => (
    <CheckRow
      key={check.key}
      idPrefix={idPrefix}
      check={check}
      checked={!!marks[check.key]}
      onCheckedChange={(done) => toggle(check, done)}
      note={notes[check.key]}
      onNoteChange={(value) => setNotes((n) => ({ ...n, [check.key]: value }))}
      onNoteBlur={() => saveNote(check)}
      meta={marks[check.key]?.byLabel ? markText(marks[check.key]!) : undefined}
      extra={
        check.field && (
          <div className="grid max-w-56 gap-1">
            <Label htmlFor={`${idPrefix}-${check.field}`} className="text-xs">
              {FIELD_LABELS[check.field]}
            </Label>
            <DateInput
              id={`${idPrefix}-${check.field}`}
              max={check.field === "board_approved_on" ? today : undefined}
              value={fields[check.field]}
              disabled={
                check.field === "board_approved_on" && !!volunteer.boardApprovedOn && enteredByDecision(volunteer)
              }
              onChange={(event) => saveField(check.field!, event.target.value)}
            />
          </div>
        )
      }
    />
  );

  const missing = (until: "cadastro" | "experiencia") =>
    missingLabels({ origin: volunteer.origin, marks, boardApprovedOn: fields.board_approved_on || null }, until);
  // o que o passo grava além dos itens
  const extras: ReactNode = (() => {
    switch (step) {
      case "cadastro":
        return volunteer.enrolledOn ? (
          <p className="m-0 text-sm text-success">
            No cadastro do grupo desde <span className="num">{dateBR(volunteer.enrolledOn)}</span>.
          </p>
        ) : (
          <EnrollForm
            volunteer={volunteer}
            today={today}
            missing={missing("cadastro")}
            joinedOn={fields.board_approved_on}
            onBusy={setSaving}
          />
        );
      case "pagamento":
        return (
          <RegistrationPayment
            enrollmentId={volunteer.id}
            idField="volunteerId"
            submitAction={volunteerPayment}
            checkKey={null}
            finance={finance}
            today={today}
          />
        );
      case "experiencia":
        return (
          <TrialForm
            volunteer={volunteer}
            today={today}
            adults={adults}
            sections={sections}
            functions={functions}
            missing={missing("experiencia")}
            advisorId={advisor?.id ?? null}
            onSaved={() => go("formacao")}
            onBusy={setSaving}
          />
        );
      case "formacao":
        return (
          <p className="m-0 text-sm">
            APF: <strong>{upperCaseName(volunteer.supervisor ?? "")}</strong>.{" "}
            {!advisor && "Quem edita a Formação grava o APF no plano."}
          </p>
        );
      default:
        return null;
    }
  })();

  // passos com formulário: o botão principal grava e segue, sem um segundo botão
  const stepForm =
    step === "cadastro" && !volunteer.enrolledOn
      ? { id: ENROLL_FORM, label: "Cadastrar no grupo", blocked: missing("cadastro").length > 0 }
      : step === "experiencia"
        ? { id: TRIAL_FORM, label: "Continuar", blocked: missing("experiencia").length > 0 }
        : null;

  const withdraw = async () => {
    const candidate = !volunteer.associateId;
    const ok = await confirmAction({
      title: candidate ? `Excluir o candidato ${upperCaseName(volunteer.name)}?` : "Encerrar a inscrição sem concluir?",
      description: candidate
        ? "O nome e tudo o que foi assinalado são apagados. Não dá para desfazer."
        : "A inscrição fica no histórico como desistência. O cadastro e as funções não mudam.",
      confirmLabel: candidate ? "Excluir candidato" : "Registrar desistência",
      destructive: true,
    });
    if (ok) run(() => finishVolunteer({}, send({ outcome: "desistencia" })));
  };

  return (
    <div className="grid gap-5">
      <p className="m-0 text-sm text-muted-foreground">
        <strong className="text-foreground">{upperCaseName(volunteer.name)}</strong> ·{" "}
        {volunteerOriginLabels[volunteer.origin].toLowerCase()} · entrevista em{" "}
        <span className="num">{dateBR(volunteer.interviewOn)}</span>
        {volunteer.trialStart && volunteer.trialEnd && (
          <>
            {" "}
            · experiência de <span className="num">{dateBR(volunteer.trialStart)}</span> a{" "}
            <span className="num">{dateBR(volunteer.trialEnd)}</span>
          </>
        )}
        {due && (
          <>
            {" "}
            · {due.label}:{" "}
            <span className={cn("num", due.tone === "late" && "font-semibold text-destructive")}>{dateBR(due.on)}</span>
          </>
        )}
      </p>
      <WizardSteps
        steps={[...steps.map(({ id, label }) => ({ id, label })), { id: VOLUNTEER_FINISH, label: "Conclusão" }]}
        current={step}
        label="Passos da inscrição do voluntário"
      />

      {finishing ? (
        <WizardPanel
          key={VOLUNTEER_FINISH}
          focusTitle={moved}
          title="Conclusão"
          description="Revise o que ficou sem marcar e conclua. O histórico guarda quem fez cada item e quando."
        >
          <Finish
            volunteer={volunteer}
            steps={steps}
            marked={marks}
            onGo={go}
            row={(check) => row(check, "conclusao")}
          />
        </WizardPanel>
      ) : (
        <WizardPanel
          key={current.id}
          focusTitle={moved}
          title={current.title}
          description={<StepMeta code="POP 03" pop={current.pop} roles={current.roles} />}
        >
          <StepBody
            speech={<SpeechNotes items={current.speech} />}
            checks={
              current.checks.length > 0 && (
                <CheckList label="Assinalar">{current.checks.map((check) => row(check, "andamento"))}</CheckList>
              )
            }
          >
            {extras}
            {volunteer.enrolledOn &&
              !canEditControl &&
              (current.id === "experiencia" || current.checks.some((check) => check.control)) && (
                <p className="m-0 text-xs text-muted-foreground">
                  Quem atualiza o Controle de dados é{" "}
                  {editors.length ? editors.join(", ") : "quem tem permissão no Controle de dados"}. Aqui fica o
                  registro do que foi feito.
                </p>
              )}
          </StepBody>
        </WizardPanel>
      )}

      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          if (finishing) run(() => finishVolunteer({}, send({ outcome: "concluida" })));
          else if (reachable(next)) go(next);
        }}
      >
        <WizardFooter
          back={
            <div className="flex flex-wrap items-center gap-2">
              {index > 0 ? (
                <Button type="button" variant="ghost" size="lg" onClick={() => go(steps[index - 1]!.id)}>
                  Voltar
                </Button>
              ) : (
                <Link href="/associados" className={buttonVariants({ variant: "ghost", size: "lg" })}>
                  Sair
                </Link>
              )}
              <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={withdraw}>
                Não vai seguir
              </Button>
            </div>
          }
        >
          {finishing ? (
            <>
              <Button type="submit" size="lg" disabled={busy || !volunteer.functionId}>
                {busy ? "Concluindo…" : "Concluir"}
              </Button>
              <Button type="button" variant="outline" size="lg" className="print:hidden" onClick={() => window.print()}>
                <IconPrinter aria-hidden /> Imprimir
              </Button>
            </>
          ) : stepForm ? (
            <Button type="submit" size="lg" form={stepForm.id} disabled={busy || stepForm.blocked}>
              {saving ? "Salvando…" : stepForm.label}
            </Button>
          ) : (
            reachable(next) && (
              <Button type="submit" size="lg">
                {next === VOLUNTEER_FINISH ? "Revisar e concluir" : "Continuar"}
              </Button>
            )
          )}
        </WizardFooter>
      </form>
    </div>
  );
}

function Finish({
  volunteer,
  steps,
  marked,
  onGo,
  row,
}: {
  volunteer: Volunteer;
  steps: VolunteerStep[];
  marked: Volunteer["marks"];
  onGo: (step: VolunteerStepKey) => void;
  row: (check: VolunteerCheck) => ReactNode;
}) {
  // a lista é a da chegada ao passo: marcar aqui não some com a linha (dá para desmarcar)
  const [keys] = useState(
    () => new Set(steps.flatMap((step) => step.checks.filter((check) => !marked[check.key]).map((check) => check.key))),
  );
  const groups = steps
    .map((step) => ({ step, checks: step.checks.filter((check) => keys.has(check.key)) }))
    .filter((group) => group.checks.length > 0);
  const left = [...keys].filter((key) => !marked[key]).length;
  return (
    <div className="grid gap-4">
      {volunteer.functionId ? (
        <p className="m-0 text-sm">
          O fim da experiência, o novo ATV, a ficha médica e a integração seguem no Controle de dados. O Início avisa
          quando o ATV estiver para vencer.
        </p>
      ) : (
        <p className="m-0 text-sm">
          <strong>A função entra quando a experiência começar.</strong> Volte neste dia para registrá-la e concluir; o
          Início avisa.
        </p>
      )}
      <p className="m-0 text-sm text-muted-foreground">
        {left === 0 ? "Todos os itens assinalados." : `${left} ${left === 1 ? "item" : "itens"} sem marcar.`}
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
                <button
                  type="button"
                  className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
                  onClick={() => onGo(step.id)}
                >
                  Ir ao passo
                </button>
              </header>
              <CheckList label={`Sem marcar em ${step.label}`} hideLabel>
                {checks.map((check) => row(check))}
              </CheckList>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
