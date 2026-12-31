"use client";

import { useActionState, useEffect, useState } from "react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Checkbox } from "@geas/ui/components/checkbox";
import { DateInput } from "@geas/ui/components/date-input";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionCombobox, OptionSelect } from "@geas/ui/components/option-controls";
import { upperCaseName } from "@geas/ui/lib/text";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { enrollVolunteer, saveTrial } from "@/app/(associados)/associados/voluntarios/actions";
import {
  FUNCTION_KINDS,
  FUNCTION_TITLE_SUGGESTIONS,
  functionKindLabels,
  isFunctionKind,
  type AssociateFunction,
} from "@/lib/associates/controls";
import { branchLabels, type SectionItem } from "@/lib/associates/model";
import { suggestedTrialEnd, trialLengthNote, volunteerAgeIssue } from "@/lib/associates/volunteer";
import { dateBR } from "@/lib/format";
import type { Volunteer } from "@/lib/server/associates/volunteer";

/** Adulto ativo do grupo (quem acompanha, APF). */
export type AdultOption = { id: string; name: string };

export const kindOptions = FUNCTION_KINDS.map((kind) => ({ value: kind, label: functionKindLabels[kind] }));
const NEW_FUNCTION = "nova";
const FIELDS = "grid items-start gap-x-2 gap-y-3 sm:grid-cols-2";

const adultOptions = (adults: AdultOption[], except: string | null) =>
  adults.filter((adult) => adult.id !== except).map((adult) => ({ value: adult.id, label: upperCaseName(adult.name) }));

/** Ids dos formulários: quem envia é o botão principal do rodapé do assistente. */
export const ENROLL_FORM = "volunteer-enroll";
export const TRIAL_FORM = "volunteer-trial";

/** O botão que envia fica fora do formulário: avisa o assistente enquanto grava. */
function useBusy(busy: boolean, onBusy: (busy: boolean) => void) {
  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy, onBusy]);
}

/** Passo Cadastro: confere os dados e põe o candidato no cadastro do grupo. */
export function EnrollForm({
  volunteer,
  today,
  missing,
  joinedOn,
  onBusy,
}: {
  volunteer: Volunteer;
  today: string;
  /** Data da decisão de ingresso. */
  joinedOn: string;
  /** Requisitos da seleção ainda sem marcar. */
  missing: string[];
  onBusy: (busy: boolean) => void;
}) {
  const [state, action, saving] = useActionState(enrollVolunteer, {} as ActionResult);
  useBusy(saving, onBusy);
  useActionToast(state);
  const pioneer = volunteer.origin === "pioneiro";
  return (
    <ActionForm
      id={ENROLL_FORM}
      action={action}
      result={state}
      className="grid gap-4"
      validate={(data) => {
        const birth = String(data.get("birthDate") ?? "");
        const issue = birth && joinedOn ? volunteerAgeIssue(birth, joinedOn) : null;
        return issue ? [{ field: "birthDate", message: issue }] : [];
      }}
    >
      <input type="hidden" name="volunteerId" value={volunteer.id} />
      <div className={FIELDS}>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="volunteer-enroll-name">Nome completo</Label>
          <Input
            id="volunteer-enroll-name"
            name="name"
            className="uppercase"
            required
            minLength={2}
            maxLength={120}
            defaultValue={volunteer.name}
            autoComplete="off"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="volunteer-enroll-birth">Nascimento</Label>
          <DateInput
            id="volunteer-enroll-birth"
            name="birthDate"
            required
            max={today}
            defaultValue={volunteer.birthDate ?? ""}
          />
        </div>
      </div>
      {pioneer ? (
        <p className="m-0 text-sm text-muted-foreground">
          O cadastro passa do Ramo Pioneiro para Adulto. A entrada no grupo não muda.
        </p>
      ) : (
        joinedOn && (
          <p className="m-0 text-sm text-muted-foreground">
            {volunteer.origin === "retorno" ? "Reingresso" : "Ingresso"} em{" "}
            <span className="num">{dateBR(joinedOn)}</span>, a data da decisão da Diretoria.
          </p>
        )
      )}
      {missing.length > 0 && (
        <div className="grid gap-1 text-sm">
          <p className="m-0 font-semibold">Antes de cadastrar, falta na Seleção:</p>
          <ul className="m-0 grid list-disc gap-0.5 pl-5 marker:text-muted-foreground">
            {missing.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </div>
      )}
    </ActionForm>
  );
}

/** Tipo, seção (escotista), cargo e "eleito" (diretor), com os nomes que a action lê. */
function FunctionFields({
  sections,
  initialKind,
  initialTitle,
}: {
  sections: SectionItem[];
  initialKind: string;
  initialTitle: string;
}) {
  const [kind, setKind] = useState(initialKind);
  const [sectionId, setSectionId] = useState("");
  const [elected, setElected] = useState(false);
  const suggestions = isFunctionKind(kind) ? FUNCTION_TITLE_SUGGESTIONS[kind] : [];
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="sectionId" value={kind === "escotista" ? sectionId : ""} />
      <div className="grid gap-1.5">
        <Label htmlFor="volunteer-kind">Tipo da função</Label>
        <OptionSelect id="volunteer-kind" value={kind} onValueChange={setKind} options={kindOptions} />
      </div>
      {kind === "escotista" && (
        <div className="grid gap-1.5">
          <Label htmlFor="volunteer-section">Seção</Label>
          <OptionSelect
            id="volunteer-section"
            value={sectionId}
            onValueChange={setSectionId}
            options={sections
              .filter((section) => section.active)
              .map((section) => ({ value: section.id, label: section.name, detail: branchLabels[section.branch] }))}
          />
        </div>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="volunteer-title">Cargo (opcional)</Label>
        <Input
          id="volunteer-title"
          name="title"
          maxLength={80}
          defaultValue={initialTitle}
          autoComplete="off"
          list={suggestions.length ? "volunteer-title-suggestions" : undefined}
        />
        {suggestions.length > 0 && (
          <datalist id="volunteer-title-suggestions">
            {suggestions.map((title) => (
              <option key={title} value={title} />
            ))}
          </datalist>
        )}
      </div>
      {kind === "dirigente" && (
        <div className="flex items-center gap-2 sm:col-span-2">
          <Checkbox
            id="volunteer-elected"
            checked={elected}
            onCheckedChange={(checked) => setElected(checked === true)}
          />
          <input type="hidden" name="elected" value={elected ? "on" : ""} />
          <Label htmlFor="volunteer-elected">Eleito (membro eleito da diretoria)</Label>
        </div>
      )}
    </>
  );
}

function SupervisorField({
  adults,
  except,
  value,
  onChange,
}: {
  adults: AdultOption[];
  except: string | null;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-1.5 sm:col-span-2">
      <Label htmlFor="volunteer-supervisor">Quem acompanha (APF)</Label>
      <OptionCombobox
        id="volunteer-supervisor"
        value={value}
        onValueChange={onChange}
        options={adultOptions(adults, except)}
        placeholder="Buscar adulto do grupo…"
      />
      <input type="hidden" name="supervisorId" value={value} />
    </div>
  );
}

const functionText = (fn: AssociateFunction) =>
  [functionKindLabels[fn.kind], fn.title, fn.section].filter(Boolean).join(" · ");

/** Passo Experiência: função, quem acompanha, início e término do ATV. */
export function TrialForm({
  volunteer,
  today,
  adults,
  sections,
  functions,
  missing,
  advisorId,
  onSaved,
  onBusy,
}: {
  volunteer: Volunteer;
  today: string;
  adults: AdultOption[];
  sections: SectionItem[];
  /** Funções em exercício do voluntário. */
  functions: AssociateFunction[];
  missing: string[];
  /** APF que a pessoa já tem no plano de formação. */
  advisorId: string | null;
  onSaved: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const [state, action, saving] = useActionState(async (previous: ActionResult, data: FormData) => {
    const result = await saveTrial(previous, data);
    if (!result.error) onSaved();
    return result;
  }, {} as ActionResult);
  useActionToast(state);
  useBusy(saving, onBusy);
  const [functionId, setFunctionId] = useState(
    functions.some((fn) => fn.id === volunteer.functionId) ? volunteer.functionId! : NEW_FUNCTION,
  );
  const [supervisorId, setSupervisorId] = useState(volunteer.supervisorId ?? advisorId ?? "");
  const [start, setStart] = useState(volunteer.trialStart ?? today);
  const [end, setEnd] = useState(volunteer.trialEnd ?? suggestedTrialEnd(start));
  const note = trialLengthNote(start, end);
  const later = start > today;
  // sem mudança, "Continuar" só segue
  const same =
    start === volunteer.trialStart &&
    end === volunteer.trialEnd &&
    supervisorId === volunteer.supervisorId &&
    (functionId === NEW_FUNCTION ? later && !volunteer.functionId : functionId === volunteer.functionId);
  const submit = (data: FormData) => (same ? onSaved() : action(data));
  return (
    <ActionForm id={TRIAL_FORM} action={submit} result={state} className="grid gap-4" aria-labelledby="trial-title">
      <h3 id="trial-title" className="m-0 text-sm font-semibold">
        Experiência (ATV)
      </h3>
      <input type="hidden" name="volunteerId" value={volunteer.id} />
      <input type="hidden" name="functionId" value={functionId === NEW_FUNCTION ? "" : functionId} />
      <div className={FIELDS}>
        {functions.length > 0 && (
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="volunteer-function">Função</Label>
            <OptionSelect
              id="volunteer-function"
              value={functionId}
              onValueChange={setFunctionId}
              options={[
                ...functions.map((fn) => ({ value: fn.id, label: functionText(fn) })),
                { value: NEW_FUNCTION, label: "Nova função" },
              ]}
            />
          </div>
        )}
        {functionId === NEW_FUNCTION && !later && (
          <FunctionFields
            sections={sections}
            initialKind={volunteer.intendedKind ?? ""}
            initialTitle={volunteer.intendedTitle ?? ""}
          />
        )}
        <SupervisorField
          adults={adults}
          except={volunteer.associateId}
          value={supervisorId}
          onChange={setSupervisorId}
        />
        <div className="grid gap-1.5">
          <Label htmlFor="volunteer-start">Início</Label>
          <DateInput
            id="volunteer-start"
            name="start"
            required
            value={start}
            onChange={(event) => {
              // o término acompanha o início enquanto for o sugerido
              if (!end || end === suggestedTrialEnd(start)) setEnd(suggestedTrialEnd(event.target.value));
              setStart(event.target.value);
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="volunteer-end">Término</Label>
          <DateInput
            id="volunteer-end"
            name="end"
            required
            min={start || undefined}
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        </div>
      </div>
      {note ? (
        <p className="m-0 text-sm text-caution">{note}</p>
      ) : (
        <p className="m-0 text-sm text-muted-foreground">
          O término sugerido é de três meses; a diretriz do grupo é de um a quatro. Perto dele, o Início avisa que o ATV
          vence.
        </p>
      )}
      {later && functionId === NEW_FUNCTION && (
        <p className="m-0 text-sm text-muted-foreground">
          A função é registrada quando a experiência começar. O Início avisa no dia.
        </p>
      )}
      {!later && volunteer.trialStart && !volunteer.functionId && (
        <p className="m-0 text-sm font-semibold">
          A experiência começou: confira a função e continue para registrá-la.
        </p>
      )}
      {missing.length > 0 && (
        <div className="grid gap-1 text-sm">
          <p className="m-0 font-semibold">Antes de começar, falta assinalar:</p>
          <ul className="m-0 grid list-disc gap-0.5 pl-5 marker:text-muted-foreground">
            {missing.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </div>
      )}
    </ActionForm>
  );
}
