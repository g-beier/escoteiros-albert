"use client";

import { useActionState, useMemo, useState, type ReactNode } from "react";
import { IconAlertTriangle, IconInfoCircle, IconPlus, IconTrash } from "@tabler/icons-react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Alert, AlertDescription } from "@geas/ui/components/alert";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import {
  Field as ChoiceField,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@geas/ui/components/field";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { CreatableCombobox, OptionSelect } from "@geas/ui/components/option-controls";
import { RadioGroup, RadioGroupItem } from "@geas/ui/components/radio-group";
import { Textarea } from "@geas/ui/components/textarea";
import { WizardFooter, WizardPanel, WizardSteps } from "@geas/ui/components/wizard";
import { upperCaseName } from "@geas/ui/lib/text";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { LastListLink } from "@/components/shell/last-list";
import { enrollAssociate } from "@/app/(associados)/associados/inscricao/actions";
import { useToday } from "@/components/shell/use-today";
import {
  branchForAge,
  enrollmentContext,
  enrollmentOriginLabels,
  enrollmentSteps,
  ENROLLMENT_ORIGINS,
  medicalDueOn,
  monthsOld,
  normalizeName,
  sameAsPerson,
  VISITOR,
  type EnrollmentCheck,
  type EnrollmentOrigin,
  type EnrollmentStepId,
} from "@/lib/associates/enrollment";
import {
  branchLabels,
  NICKNAME_MAX,
  patrolChoices,
  sectionChoices,
  sectionVacancy,
  SCOUT_BRANCHES,
  vacancyLabel,
  type PatrolItem,
  type ScoutBranch,
  type SectionItem,
} from "@/lib/associates/model";
import {
  familyChoices,
  isKinship,
  kinshipLabels,
  KINSHIPS,
  type Kinship,
  type Relative,
} from "@/lib/associates/relatives";
import { dateBR } from "@/lib/format";
import { CheckList, CheckRow, SpeechNotes, StepBody, StepMeta } from "./parts";

type Modality = "provisorio" | "definitivo" | "visitante";
type Person = { id: string; name: string; birth_date: string | null; active: boolean; branch: ScoutBranch };
type FamilyDraft = {
  row: number;
  relativeId: string;
  name: string;
  kinship: Kinship;
  other: string;
  legal: boolean;
};

const YOUTH_BRANCHES = SCOUT_BRANCHES.filter((b) => b !== "adulto");

const MODALITIES: { value: Modality; title: string; hint: string }[] = [
  { value: "provisorio", title: "Provisório", hint: "Até 30 dias corridos, sem prorrogação. O caminho preferido." },
  {
    value: "definitivo",
    title: "Definitivo",
    hint: "Ingresso direto, por exemplo numa transferência com registro válido.",
  },
  { value: "visitante", title: "Visitante", hint: "Um dia, sem pernoite. Só orientação: nada é gravado aqui." },
];

const ORIGIN_HINTS: Record<EnrollmentOrigin, string> = {
  novo: "Sem registro válido no Paxtu.",
  transferencia: "Registro válido em outro grupo: transferir, não duplicar.",
  retorno: "Já foi do grupo: reingresso.",
};

const ageText = (months: number | null) => {
  if (months === null) return null;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return `${years} ${years === 1 ? "ano" : "anos"}${rest ? ` e ${rest} ${rest === 1 ? "mês" : "meses"}` : ""}`;
};

/**
 * Nova inscrição pelo POP 01: triagem (dados, duplicidade, situação no Paxtu, modalidade, ramo e seção com as vagas),
 * responsáveis, documentos e, no passo "Cadastro", a gravação de tudo (o associado, os familiares, o Controle de dados
 * e o andamento). Depois de gravar, o andamento segue em /associados/inscricao/<id>. Visitante só orienta.
 */
export function NewEnrollmentWizard({
  today: serverToday,
  sections,
  patrols,
  counts,
  people,
  quarantined,
  relatives,
  canEditControl,
  editors,
}: {
  today: string;
  sections: SectionItem[];
  patrols: PatrolItem[];
  /** Jovens ativos por seção. */
  counts: Record<string, number>;
  people: Person[];
  quarantined: string[];
  relatives: Relative[];
  /** `controle:editar`: o Controle de dados é atualizado junto. */
  canEditControl: boolean;
  /** Quem edita o Controle de dados (para quem não edita). */
  editors: string[];
}) {
  const today = useToday(serverToday);
  const [step, setStep] = useState<EnrollmentStepId | "visitante">("triagem");
  const [moved, setMoved] = useState(false);
  const go = (next: EnrollmentStepId | "visitante") => {
    setStep(next);
    setMoved(true);
  };

  // triagem
  const [name, setName] = useState("");
  const [birth, setBirth] = useState("");
  const [modality, setModality] = useState<Modality>("provisorio");
  const [origin, setOrigin] = useState<EnrollmentOrigin>("novo");
  const [existingId, setExistingId] = useState<string | null>(null);
  const [branch, setBranch] = useState<ScoutBranch | "">("");
  const [sectionId, setSectionId] = useState("");
  const [overCapacity, setOverCapacity] = useState(false);
  const [capacityNote, setCapacityNote] = useState("");
  // itens e observações
  const [checks, setChecks] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState<Record<string, string>>({});
  // responsáveis
  const [family, setFamily] = useState<FamilyDraft[]>([]);
  const [financialRow, setFinancialRow] = useState<number | null>(null);
  const [nextRow, setNextRow] = useState(0);
  // cadastro
  const [joinedOn, setJoinedOn] = useState(serverToday);
  const [patrolId, setPatrolId] = useState("");
  const [nickname, setNickname] = useState("");
  const [associateNotes, setAssociateNotes] = useState("");
  const [medicalDue, setMedicalDue] = useState<string | null>(null);

  const months = monthsOld(birth || null, today);
  const suggestion = branchForAge(months);
  const chosenBranch = (branch || suggestion.branch || "") as ScoutBranch | "";
  const ctx = enrollmentContext(
    { flow: "inscricao", modality: modality === "definitivo" ? "definitivo" : "provisorio", origin },
    { branch: (chosenBranch || "lobinho") as ScoutBranch, birth_date: birth || null },
    today,
  );
  const steps = enrollmentSteps(ctx);
  const draftSteps = steps.filter((s) => s.draft);
  const stepOf = (id: EnrollmentStepId) => steps.find((s) => s.id === id)!;
  const medicalDueOnValue = medicalDue ?? medicalDueOn(joinedOn || today);

  const sectionList = chosenBranch ? sectionChoices(sections, chosenBranch) : [];
  const vacancy = (id: string) => sectionVacancy(chosenBranch as ScoutBranch, counts[id] ?? 0);
  const chosenSection = sectionList.find((s) => s.id === sectionId) ?? null;
  const full = !!chosenSection && vacancy(chosenSection.id).full;

  const matches = useMemo(() => {
    if (normalizeName(name).length < 3) return [];
    return people.filter((p) => sameAsPerson({ name, birth: birth || null }, p)).slice(0, 5);
  }, [name, birth, people]);
  const activeMatch = matches.find((p) => p.active) ?? null;
  const quarantineMatch = quarantined.some((q) => normalizeName(q) === normalizeName(name));

  const toggle = (key: string, on: boolean) =>
    setChecks((current) => {
      const next = new Set(current);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  const missingRequired = (id: EnrollmentStepId) => stepOf(id).checks.filter((c) => c.required && !checks.has(c.key));

  const triageReady =
    name.trim().length >= 2 &&
    !!birth &&
    (modality === "visitante" ||
      (!!chosenBranch && !!sectionId && (!full || (overCapacity && capacityNote.trim().length > 2)))) &&
    !activeMatch;

  const next = (current: EnrollmentStepId) => {
    const index = draftSteps.findIndex((s) => s.id === current);
    return draftSteps[index + 1]?.id ?? "cadastro";
  };
  const previous = (current: EnrollmentStepId) => {
    const index = draftSteps.findIndex((s) => s.id === current);
    return draftSteps[index - 1]?.id ?? "triagem";
  };

  const [state, action, saving] = useActionState(
    async (prev: ActionResult, data: FormData) => enrollAssociate(prev, data),
    {} as ActionResult,
  );
  useActionToast(state);

  const renderChecks = (list: EnrollmentCheck[], extraFor?: (check: EnrollmentCheck) => ReactNode) =>
    list.map((check) => (
      <CheckRow
        key={check.key}
        idPrefix="inscricao"
        check={check}
        checked={checks.has(check.key)}
        onCheckedChange={(on) => toggle(check.key, on)}
        note={notes[check.key]}
        onNoteChange={(value) => setNotes((current) => ({ ...current, [check.key]: value }))}
        extra={extraFor?.(check)}
      />
    ));

  const barSteps =
    step === "visitante"
      ? [
          { id: "triagem", label: "Triagem" },
          { id: "visitante", label: "Visitante" },
        ]
      : steps.map((s) => ({ id: s.id, label: s.label }));

  const backLink = (
    <LastListLink scope="associados" className={buttonVariants({ variant: "ghost", size: "lg" })}>
      Cancelar
    </LastListLink>
  );
  const backButton = (to: EnrollmentStepId) => (
    <Button type="button" variant="ghost" size="lg" onClick={() => go(to)}>
      Voltar
    </Button>
  );

  return (
    <div className="grid gap-5">
      <WizardSteps steps={barSteps} current={step} label="Passos da inscrição" />

      {step === "triagem" && (
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            if (!triageReady || (modality !== "visitante" && missingRequired("triagem").length)) return;
            go(modality === "visitante" ? "visitante" : next("triagem"));
          }}
        >
          <WizardPanel
            focusTitle={moved}
            title={stepOf("triagem").title}
            description={<StepMeta pop={stepOf("triagem").pop} roles={stepOf("triagem").roles} />}
          >
            <StepBody
              speech={<SpeechNotes items={stepOf("triagem").speech} />}
              checks={
                modality !== "visitante" && (
                  <CheckList label="Assinalar">{renderChecks(stepOf("triagem").checks)}</CheckList>
                )
              }
            >
              <div className="grid items-start gap-x-2 gap-y-3 sm:grid-cols-3">
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label htmlFor="enroll-name">Nome completo</Label>
                  <Input
                    id="enroll-name"
                    className="uppercase"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    autoComplete="off"
                    onChange={(event) => {
                      setName(event.target.value);
                      setExistingId(null);
                    }}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="enroll-birth">Nascimento</Label>
                  <Input
                    id="enroll-birth"
                    type="date"
                    required
                    max={today}
                    value={birth}
                    className="num"
                    onChange={(event) => {
                      setBirth(event.target.value);
                      setBranch("");
                      setSectionId("");
                    }}
                  />
                </div>
              </div>
              {months !== null && (
                <p className="m-0 text-sm">
                  <span className="num">{ageText(months)}</span>
                  {suggestion.branch ? (
                    <>
                      {" "}
                      · ramo sugerido: <strong>{branchLabels[suggestion.branch]}</strong>
                    </>
                  ) : null}
                  {suggestion.note && <span className="block text-xs text-muted-foreground">{suggestion.note}</span>}
                  {suggestion.alternative && (
                    <span className="block text-xs text-muted-foreground">
                      Caso limítrofe: ouvir o jovem e a família e preferir o seguinte (
                      {branchLabels[suggestion.branch!]}
                      ); {branchLabels[suggestion.alternative]} também é possível.
                    </span>
                  )}
                </p>
              )}
              {activeMatch && (
                <Alert variant="destructive">
                  <IconAlertTriangle aria-hidden />
                  <AlertDescription>
                    {upperCaseName(activeMatch.name)} já é associado ativo.{" "}
                    <Link href={`/associados/${activeMatch.id}`}>Ver o cadastro</Link>. Não duplicar.
                  </AlertDescription>
                </Alert>
              )}
              {matches
                .filter((p) => !p.active)
                .map((p) => (
                  <Alert key={p.id}>
                    <IconInfoCircle aria-hidden />
                    <AlertDescription className="grid gap-2">
                      <span>
                        {upperCaseName(p.name)}
                        {p.birth_date ? ` (nascido em ${dateBR(p.birth_date)})` : ""} já foi do grupo (
                        {branchLabels[p.branch]}).
                      </span>
                      <span>
                        <Button
                          type="button"
                          size="sm"
                          variant={existingId === p.id ? "default" : "outline"}
                          aria-pressed={existingId === p.id}
                          onClick={() => {
                            if (existingId === p.id) {
                              setExistingId(null);
                              setOrigin("novo");
                            } else {
                              setExistingId(p.id);
                              setOrigin("retorno");
                              if (!birth && p.birth_date) setBirth(p.birth_date);
                            }
                          }}
                        >
                          {existingId === p.id ? "Retorno deste cadastro ✓" : "É a mesma pessoa: retorno"}
                        </Button>
                      </span>
                    </AlertDescription>
                  </Alert>
                ))}
              {quarantineMatch && (
                <Alert>
                  <IconInfoCircle aria-hidden />
                  <AlertDescription>
                    Há um cadastro com este nome em Excluídos (quarentena). Se for a mesma pessoa, peça a quem exclui
                    cadastros para restaurá-lo em vez de cadastrar de novo.
                  </AlertDescription>
                </Alert>
              )}

              <ChoiceGroup
                legend="Situação no Paxtu"
                value={origin}
                onChange={(value) => {
                  setOrigin(value as EnrollmentOrigin);
                  if (value !== "retorno") setExistingId(null);
                }}
                options={ENROLLMENT_ORIGINS.map((value) => ({
                  value,
                  title: enrollmentOriginLabels[value],
                  hint: ORIGIN_HINTS[value],
                }))}
                columns={3}
              />
              <ChoiceGroup
                legend="Registro"
                value={modality}
                onChange={(value) => setModality(value as Modality)}
                options={MODALITIES}
                columns={3}
              />

              {modality !== "visitante" && (
                <div className="grid items-start gap-x-2 gap-y-3 sm:grid-cols-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="enroll-branch">Ramo</Label>
                    <OptionSelect
                      id="enroll-branch"
                      value={chosenBranch}
                      onValueChange={(value) => {
                        setBranch(value as ScoutBranch);
                        setSectionId("");
                        setOverCapacity(false);
                      }}
                      options={YOUTH_BRANCHES.map((b) => ({
                        value: b,
                        label: branchLabels[b],
                        detail: b === suggestion.branch ? "sugerido" : undefined,
                      }))}
                    />
                  </div>
                  {chosenBranch && (
                    <div className="grid gap-1.5 sm:col-span-2">
                      <span id="enroll-section-label" className={GROUP_LABEL}>
                        Seção (vagas)
                      </span>
                      {sectionList.length ? (
                        <RadioGroup
                          value={sectionId}
                          onValueChange={(value) => {
                            setSectionId(String(value));
                            setOverCapacity(false);
                          }}
                          className="grid gap-2 sm:grid-cols-2"
                          aria-labelledby="enroll-section-label"
                        >
                          {sectionList.map((section) => {
                            const v = vacancy(section.id);
                            return (
                              <FieldLabel
                                key={section.id}
                                htmlFor={`enroll-section-${section.id}`}
                                className="has-data-checked:border-primary"
                              >
                                <ChoiceField orientation="horizontal">
                                  <FieldContent>
                                    <FieldTitle>{section.name}</FieldTitle>
                                    <FieldDescription className={cn("num", v.full && "text-destructive")}>
                                      {vacancyLabel(v)}
                                    </FieldDescription>
                                  </FieldContent>
                                  <RadioGroupItem value={section.id} id={`enroll-section-${section.id}`} />
                                </ChoiceField>
                              </FieldLabel>
                            );
                          })}
                        </RadioGroup>
                      ) : (
                        <p className="m-0 text-sm text-muted-foreground">
                          Nenhuma seção ativa do {branchLabels[chosenBranch]}. Cadastre em Configurações › Seções.
                        </p>
                      )}
                    </div>
                  )}
                  {full && chosenSection && (
                    <Alert variant="destructive" className="sm:col-span-2 sm:col-start-2">
                      <IconAlertTriangle aria-hidden />
                      <AlertDescription className="grid gap-2">
                        <span>
                          {chosenSection.name} está lotada ({vacancyLabel(vacancy(chosenSection.id))}). Sem vaga,
                          ofereça contato quando abrir uma, ou outra seção do ramo.
                        </span>
                        <span className="flex items-start gap-2">
                          <Checkbox
                            id="enroll-over"
                            checked={overCapacity}
                            onCheckedChange={(on) => setOverCapacity(on === true)}
                            className="mt-0.5"
                          />
                          <Label htmlFor="enroll-over" className="leading-snug text-foreground">
                            A Diretoria autorizou exceder o limite
                          </Label>
                        </span>
                        {overCapacity && (
                          <span className="grid gap-1">
                            <Label htmlFor="enroll-over-note" className="text-xs text-foreground">
                              Quem autorizou e por quê
                            </Label>
                            <Input
                              id="enroll-over-note"
                              maxLength={300}
                              value={capacityNote}
                              onChange={(event) => setCapacityNote(event.target.value)}
                            />
                          </span>
                        )}
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
              )}
            </StepBody>
          </WizardPanel>
          <WizardFooter back={backLink}>
            <Button
              type="submit"
              size="lg"
              disabled={!triageReady || (modality !== "visitante" && missingRequired("triagem").length > 0)}
            >
              {modality === "visitante" ? "Seguir como visitante" : "Continuar"}
            </Button>
          </WizardFooter>
        </form>
      )}

      {step === "visitante" && (
        <form className="contents" onSubmit={(event) => event.preventDefault()}>
          <WizardPanel
            focusTitle={moved}
            title={`Visita de ${upperCaseName(name)}`}
            description="Item 3 e documentação de visitante do POP 01. Nada é gravado no Gestão: o registro é no Paxtu."
          >
            <StepBody speech={<SpeechNotes items={VISITOR.speech} />}>
              <CheckList label="Assinalar">
                {renderChecks(VISITOR.checks.filter((c) => ctx.minor || c.key !== "visita_autorizacao"))}
              </CheckList>
            </StepBody>
          </WizardPanel>
          <WizardFooter back={backButton("triagem")}>
            <LastListLink scope="associados" className={buttonVariants({ size: "lg" })}>
              Concluir
            </LastListLink>
          </WizardFooter>
        </form>
      )}

      {step === "responsaveis" && (
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            if (!missingRequired("responsaveis").length) go(next("responsaveis"));
          }}
        >
          <WizardPanel
            focusTitle={moved}
            title={stepOf("responsaveis").title}
            description={<StepMeta pop={stepOf("responsaveis").pop} roles={stepOf("responsaveis").roles} />}
          >
            <StepBody
              speech={<SpeechNotes items={stepOf("responsaveis").speech} />}
              checks={<CheckList label="Assinalar">{renderChecks(stepOf("responsaveis").checks)}</CheckList>}
            >
              {ctx.minor && (
                <FamilyEditor
                  rows={family}
                  relatives={relatives}
                  people={people}
                  exclude={existingId}
                  financialRow={financialRow}
                  onFinancial={setFinancialRow}
                  onChange={setFamily}
                  onAdd={() => {
                    setFamily((rows) => [
                      ...rows,
                      { row: nextRow, relativeId: "", name: "", kinship: "mae", other: "", legal: rows.length === 0 },
                    ]);
                    if (financialRow === null) setFinancialRow(nextRow);
                    setNextRow((n) => n + 1);
                  }}
                />
              )}
              {ctx.minor && family.length > 0 && !family.some((f) => f.legal) && (
                <p className="m-0 text-xs text-destructive">Marque quem é o responsável legal.</p>
              )}
            </StepBody>
          </WizardPanel>
          <WizardFooter back={backButton(previous("responsaveis"))}>
            <Button
              type="submit"
              size="lg"
              disabled={missingRequired("responsaveis").length > 0 || !familyValid(family, ctx.minor)}
            >
              Continuar
            </Button>
          </WizardFooter>
        </form>
      )}

      {step === "documentos" && (
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            if (!missingRequired("documentos").length) go("cadastro");
          }}
        >
          <WizardPanel
            focusTitle={moved}
            title={stepOf("documentos").title}
            description={<StepMeta pop={stepOf("documentos").pop} roles={stepOf("documentos").roles} />}
          >
            <StepBody speech={<SpeechNotes items={stepOf("documentos").speech} />}>
              <CheckList label="Assinalar">
                {renderChecks(stepOf("documentos").checks, (check) =>
                  check.field === "medical_due_on" &&
                  (modality === "provisorio" ? checks.has(check.key) : !checks.has(check.key)) ? (
                    <div className="grid max-w-56 gap-1">
                      <Label htmlFor="enroll-medical-due" className="text-xs">
                        Devolução da ficha médica até
                      </Label>
                      <Input
                        id="enroll-medical-due"
                        type="date"
                        value={medicalDueOnValue}
                        min={today}
                        className="num"
                        onChange={(event) => setMedicalDue(event.target.value || null)}
                      />
                    </div>
                  ) : null,
                )}
              </CheckList>
            </StepBody>
          </WizardPanel>
          <WizardFooter back={backButton(previous("documentos"))}>
            <Button type="submit" size="lg" disabled={missingRequired("documentos").length > 0}>
              Continuar
            </Button>
          </WizardFooter>
        </form>
      )}

      {step === "cadastro" && (
        <ActionForm action={action} result={state} className="contents">
          <input type="hidden" name="name" value={name} />
          <input type="hidden" name="birthDate" value={birth} />
          <input type="hidden" name="registration" value={modality} />
          <input type="hidden" name="origin" value={origin} />
          {existingId && <input type="hidden" name="existingId" value={existingId} />}
          <input type="hidden" name="branch" value={chosenBranch} />
          <input type="hidden" name="sectionId" value={sectionId} />
          <input type="hidden" name="patrolId" value={patrolId} />
          {[...checks]
            .filter((key) => draftSteps.some((s) => s.checks.some((c) => c.key === key)))
            .map((key) => (
              <input key={key} type="hidden" name="check" value={key} />
            ))}
          {Object.entries(notes).map(([key, value]) =>
            checks.has(key) && value.trim() ? (
              <input key={key} type="hidden" name={`note_${key}`} value={value} />
            ) : null,
          )}
          {(modality === "provisorio" ? checks.has("doc07_entregue") : !checks.has("doc07_recebida")) && (
            <input type="hidden" name="medical_due_on" value={medicalDueOnValue} />
          )}
          {full && overCapacity && <input type="hidden" name="capacityNote" value={capacityNote} />}
          {ctx.minor && family.map((f) => <FamilyHidden key={f.row} row={f} financial={financialRow === f.row} />)}
          <WizardPanel
            focusTitle={moved}
            title={stepOf("cadastro").title}
            description={<StepMeta pop={stepOf("cadastro").pop} roles={stepOf("cadastro").roles} />}
          >
            <StepBody speech={<SpeechNotes items={stepOf("cadastro").speech} />}>
              <Summary
                people={people}
                name={name}
                birth={birth}
                age={ageText(months)}
                modality={modality === "definitivo" ? "Definitivo" : "Provisório"}
                origin={enrollmentOriginLabels[origin]}
                place={
                  chosenBranch && chosenSection
                    ? `${branchLabels[chosenBranch]} › ${chosenSection.name} (${vacancyLabel(vacancy(chosenSection.id))})`
                    : "—"
                }
                family={ctx.minor ? family : []}
                relatives={relatives}
                financialRow={financialRow}
                done={draftSteps.flatMap((s) => s.checks).filter((c) => checks.has(c.key)).length}
                total={draftSteps.flatMap((s) => s.checks).length}
              />
              <div className="grid items-start gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="enroll-joined">{existingId ? "Data do reingresso" : "Entrada no grupo"}</Label>
                  <Input
                    id="enroll-joined"
                    name="joinedOn"
                    type="date"
                    required
                    max={today}
                    value={joinedOn}
                    className="num"
                    onChange={(event) => setJoinedOn(event.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="enroll-patrol">Equipe (opcional)</Label>
                  <OptionSelect
                    id="enroll-patrol"
                    value={patrolId}
                    onValueChange={setPatrolId}
                    emptyLabel="Sem equipe"
                    options={patrolChoices(patrols, sectionId).map((p) => ({ value: p.id, label: p.name }))}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="enroll-nickname">Apelido (opcional)</Label>
                  <Input
                    id="enroll-nickname"
                    name="nickname"
                    maxLength={NICKNAME_MAX}
                    value={nickname}
                    autoComplete="off"
                    placeholder="Ex.: Manu"
                    onChange={(event) => setNickname(event.target.value)}
                  />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="enroll-notes">Observações do cadastro (opcional)</Label>
                <Textarea
                  id="enroll-notes"
                  name="notes"
                  maxLength={500}
                  rows={2}
                  value={associateNotes}
                  onChange={(event) => setAssociateNotes(event.target.value)}
                />
              </div>
              <Alert>
                <IconInfoCircle aria-hidden />
                <AlertDescription>
                  {canEditControl
                    ? "Ao gravar: o cadastro, os familiares, o Controle de dados (Paxtu, termo, ficha médica, ficha de associação) e o andamento desta inscrição. Os Docs 10, 12, 13, 14 e 22 já saem atualizados."
                    : `Ao gravar: o cadastro, os familiares e o andamento desta inscrição, para revisar. O Controle de dados fica com ${editors.length ? editors.join(", ") : "quem tem permissão para marcá-lo"}.`}
                </AlertDescription>
              </Alert>
            </StepBody>
          </WizardPanel>
          <WizardFooter back={backButton(previous("cadastro"))}>
            <Button type="submit" size="lg" disabled={saving || !joinedOn}>
              {saving ? "Gravando…" : existingId ? "Gravar o retorno" : "Gravar a inscrição"}
            </Button>
          </WizardFooter>
        </ActionForm>
      )}
    </div>
  );
}

/** Rótulo de um grupo de escolhas: o mesmo corpo e espaço do `Label` de um campo, para as linhas alinharem. */
const GROUP_LABEL = "text-xs leading-none font-medium";

function ChoiceGroup({
  legend,
  value,
  onChange,
  options,
  columns,
}: {
  legend: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; title: string; hint: string }[];
  columns: 2 | 3;
}) {
  const slug = legend.toLowerCase().replace(/\W+/g, "-");
  return (
    <div className="grid gap-1.5">
      <span id={`${slug}-label`} className={GROUP_LABEL}>
        {legend}
      </span>
      <RadioGroup
        value={value}
        onValueChange={(next) => onChange(String(next))}
        className={cn("grid gap-2", columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}
        aria-labelledby={`${slug}-label`}
      >
        {options.map((option) => (
          <FieldLabel
            key={option.value}
            htmlFor={`${slug}-${option.value}`}
            className="has-data-checked:border-primary"
          >
            <ChoiceField orientation="horizontal">
              <FieldContent>
                <FieldTitle>{option.title}</FieldTitle>
                <FieldDescription>{option.hint}</FieldDescription>
              </FieldContent>
              <RadioGroupItem value={option.value} id={`${slug}-${option.value}`} />
            </ChoiceField>
          </FieldLabel>
        ))}
      </RadioGroup>
    </div>
  );
}

const familyValid = (rows: FamilyDraft[], minor: boolean) =>
  !minor ||
  rows.every(
    (f) => (f.relativeId || f.name.trim().length >= 2) && (f.kinship !== "outro" || f.other.trim().length > 0),
  );

function FamilyEditor({
  rows,
  relatives,
  people,
  exclude,
  financialRow,
  onFinancial,
  onChange,
  onAdd,
}: {
  rows: FamilyDraft[];
  relatives: Relative[];
  people: Person[];
  /** Cadastro em retorno: não é familiar de si mesmo. */
  exclude: string | null;
  financialRow: number | null;
  onFinancial: (row: number | null) => void;
  onChange: (rows: FamilyDraft[]) => void;
  onAdd: () => void;
}) {
  const update = (row: number, patch: Partial<FamilyDraft>) =>
    onChange(rows.map((f) => (f.row === row ? { ...f, ...patch } : f)));
  const choices = familyChoices(relatives, people, exclude);
  const options = choices.map(({ value, label }) => ({ value, label }));
  return (
    <fieldset className="m-0 grid gap-3 border-0 p-0">
      <legend className="mb-1.5 text-xs font-semibold text-muted-foreground uppercase">Familiares</legend>
      {rows.map((f, index) => (
        <fieldset
          key={f.row}
          className="m-0 grid items-start gap-3 rounded-md border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
        >
          <legend className="px-1 text-xs font-medium">Familiar {index + 1}</legend>
          <div className="grid gap-1.5">
            <Label htmlFor={`fam-person-${f.row}`}>Nome</Label>
            <CreatableCombobox
              id={`fam-person-${f.row}`}
              value={f.relativeId}
              text={f.name}
              onChange={({ value, text }) => update(f.row, { relativeId: value, name: text.slice(0, 120) })}
              options={options}
              createLabel="Cadastrar novo familiar"
              placeholder="Buscar ou digitar o nome completo…"
              inputClassName="[&_input]:uppercase [&_input::placeholder]:normal-case"
              aria-describedby={`fam-person-hint-${f.row}`}
            />
            <p id={`fam-person-hint-${f.row}`} className="m-0 text-xs text-muted-foreground">
              {f.relativeId
                ? choices.find((c) => c.value === f.relativeId)?.kind === "associado"
                  ? "Associado do grupo: fica ligado ao cadastro dele."
                  : "Familiar já cadastrado (de um irmão, por exemplo)."
                : f.name
                  ? "Novo familiar: será cadastrado com este nome."
                  : "Escolha da lista (familiar já cadastrado ou associado do grupo) ou digite o nome de alguém novo."}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`fam-kinship-${f.row}`}>Parentesco</Label>
            <OptionSelect
              id={`fam-kinship-${f.row}`}
              value={f.kinship}
              onValueChange={(value) => isKinship(value) && update(f.row, { kinship: value })}
              options={KINSHIPS.map((k) => ({ value: k, label: kinshipLabels[k] }))}
            />
          </div>
          {f.kinship === "outro" && (
            <div className="grid gap-1.5">
              <Label htmlFor={`fam-other-${f.row}`}>Qual parentesco</Label>
              <Input
                id={`fam-other-${f.row}`}
                maxLength={60}
                placeholder="Ex.: avó"
                value={f.other}
                onChange={(event) => update(f.row, { other: event.target.value })}
              />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:col-span-2">
            <span className="flex items-center gap-2">
              <Checkbox
                id={`fam-legal-${f.row}`}
                checked={f.legal}
                onCheckedChange={(on) => update(f.row, { legal: on === true })}
              />
              <Label htmlFor={`fam-legal-${f.row}`}>Responsável legal</Label>
            </span>
            <span className="flex items-center gap-2">
              <Checkbox
                id={`fam-financial-${f.row}`}
                checked={financialRow === f.row}
                onCheckedChange={(on) => onFinancial(on === true ? f.row : null)}
              />
              <Label htmlFor={`fam-financial-${f.row}`}>Responsável financeiro</Label>
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="ml-auto"
              onClick={() => {
                onChange(rows.filter((x) => x.row !== f.row));
                if (financialRow === f.row) onFinancial(null);
              }}
            >
              <IconTrash aria-hidden /> Remover familiar {index + 1}
            </Button>
          </div>
        </fieldset>
      ))}
      <Button type="button" variant="outline" className="justify-self-start" onClick={onAdd}>
        <IconPlus aria-hidden /> Adicionar familiar
      </Button>
    </fieldset>
  );
}

/** Familiar no formato do cadastro (`familyRows` em form-data.ts). */
function FamilyHidden({ row, financial }: { row: FamilyDraft; financial: boolean }) {
  return (
    <>
      <input type="hidden" name="familyRow" value={row.row} />
      {row.relativeId ? (
        <input type="hidden" name={`familyExisting${row.row}`} value={row.relativeId} />
      ) : (
        <input type="hidden" name={`familyName${row.row}`} value={row.name} />
      )}
      <input type="hidden" name={`familyKinship${row.row}`} value={row.kinship} />
      {row.kinship === "outro" && <input type="hidden" name={`familyOther${row.row}`} value={row.other} />}
      {row.legal && <input type="hidden" name={`familyLegal${row.row}`} value="on" />}
      {financial && <input type="hidden" name="familyFinancial" value={row.row} />}
    </>
  );
}

function Summary({
  name,
  birth,
  age,
  modality,
  origin,
  place,
  family,
  relatives,
  people,
  financialRow,
  done,
  total,
}: {
  name: string;
  birth: string;
  age: string | null;
  modality: string;
  origin: string;
  place: string;
  family: FamilyDraft[];
  relatives: Relative[];
  people: Person[];
  financialRow: number | null;
  done: number;
  total: number;
}) {
  const familyText = family
    .map((f) => {
      const who = f.relativeId.startsWith("a:")
        ? (people.find((p) => p.id === f.relativeId.slice(2))?.name ?? "")
        : f.relativeId
          ? (relatives.find((r) => r.id === f.relativeId)?.name ?? "")
          : f.name;
      const roles = [f.legal && "legal", financialRow === f.row && "financeiro"].filter(Boolean).join(", ");
      const kin = f.kinship === "outro" ? f.other || "outro" : kinshipLabels[f.kinship].toLowerCase();
      return `${upperCaseName(who)} (${kin}${roles ? `; ${roles}` : ""})`;
    })
    .join(" · ");
  return (
    <dl className="m-0 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[max-content_1fr]">
      <dt className="text-muted-foreground">Jovem</dt>
      <dd className="m-0 font-medium">{upperCaseName(name)}</dd>
      <dt className="text-muted-foreground">Nascimento</dt>
      <dd className="m-0 num">
        {birth ? dateBR(birth) : "—"}
        {age ? ` · ${age}` : ""}
      </dd>
      <dt className="text-muted-foreground">Registro</dt>
      <dd className="m-0">
        {modality} · {origin}
      </dd>
      <dt className="text-muted-foreground">Ramo e seção</dt>
      <dd className="m-0">{place}</dd>
      {family.length > 0 && (
        <>
          <dt className="text-muted-foreground">Familiares</dt>
          <dd className="m-0">{familyText}</dd>
        </>
      )}
      <dt className="text-muted-foreground">Assinalados</dt>
      <dd className="m-0 num">
        {done} de {total} itens da triagem, responsáveis e documentos
      </dd>
    </dl>
  );
}
