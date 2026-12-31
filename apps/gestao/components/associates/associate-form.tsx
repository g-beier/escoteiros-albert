"use client";

import { Link } from "@geas/ui/components/link";
import { useActionState, useState } from "react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import {
  Field as ChoiceField,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@geas/ui/components/field";
import { FormFooter } from "@geas/ui/components/form-footer";
import { Label, RequiredNote } from "@geas/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@geas/ui/components/radio-group";
import { Textarea } from "@geas/ui/components/textarea";
import { CreatableCombobox } from "@geas/ui/components/option-controls";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { useLastList } from "@/components/shell/last-list";
import { saveAssociate } from "@/app/(associados)/associados/actions";
import { quickAssociate } from "@/app/(gestao)/rapido/actions";
import {
  NICKNAME_MAX,
  REGISTRATIONS,
  registrationLabels,
  type AssociateProfile,
  type Placement,
  type Registration,
} from "@/lib/associates/model";
import { familyChoices, type FamilyChoice, type Relative } from "@/lib/associates/relatives";
import { EMPTY_PLACEMENT, PlacementFields, PlacementSelect, type Catalog } from "./placement-select";
import { ActionForm } from "@geas/ui/components/action-form";
import { useToday } from "@/components/shell/use-today";
import { enqueue, formEntries, isConnectionError, offlineQueueAvailable } from "@/lib/offline-queue";

/** Campo com rótulo visível acima. */
export function Field({
  id,
  label,
  hint,
  required,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  /** Asterisco no rótulo. */
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      {children}
      {hint && <p className="m-0 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/**
 * Cadastro e edição do associado, com a divisão (ramo, seção, equipe). Na edição ela é corrigida sem histórico (055):
 * a passagem de ramo, cerimônia registrada, fica no detalhe. Datas opcionais; sem data de entrada, a entrada fica
 * registrada na data do cadastro.
 * `quick`: cadastro pelo registro rápido (/rapido/associado), que fica para revisar; no celular, os botões
 * ficam presos ao pé da tela. Sem sinal, vai para a fila do aparelho (lib/offline-queue.ts) de `userId`.
 * O cadastro completo permite escolher o registro e preencher o apelido.
 */

/** O ramo vem de um seletor (campo oculto): o `required` do HTML não o alcança. */
const placementIssues = (data: FormData) =>
  data.get("branch") ? [] : [{ field: "branch", message: "Escolha o ramo, a seção ou a equipe.", missing: true }];

const REGISTRATION_HINTS: Record<Registration, string> = {
  provisorio: "Ainda sem o registro anual efetivado na UEB.",
  definitivo: "Registro efetivado na UEB.",
};
export function AssociateForm({
  catalog,
  associate,
  today: serverToday,
  quick = false,
  relatives = [],
  familyAssociates = [],
  userId,
}: {
  catalog: Catalog;
  associate?: AssociateProfile;
  today: string;
  quick?: boolean;
  relatives?: Relative[];
  /** Associados que podem ser o familiar (a mãe escotista): entram no seletor como `a:<id>`. */
  familyAssociates?: { id: string; name: string; active: boolean; branch: string }[];
  /** Dono dos registros guardados na fila sem sinal (só no registro rápido). */
  userId?: string;
}) {
  const today = useToday(serverToday);
  const list = useLastList("associados");
  const [state, action, pending] = useActionState(async (previous: ActionResult, formData: FormData) => {
    if (!quick) return saveAssociate(previous, formData);
    if (!userId || !offlineQueueAvailable()) return quickAssociate(previous, formData);
    // a mesma chave online e na fila: se a resposta se perder no caminho, o reenvio não grava de novo
    const clientKey = crypto.randomUUID();
    const payload = formEntries(formData);
    const queue = async (): Promise<ActionResult> => {
      const label = `Novo associado: ${String(formData.get("name") ?? "").trim()}`;
      await enqueue({ kind: "associado", key: clientKey, userId, label, payload });
      return { success: "Sem sinal: cadastro guardado na fila. Vai ser enviado quando a conexão voltar." };
    };
    formData.set("clientKey", clientKey);
    try {
      return await quickAssociate(previous, formData);
    } catch (error) {
      if (isConnectionError(error)) return queue();
      throw error;
    }
  }, {} as ActionResult);
  useActionToast(state);
  const current: Placement | undefined = associate && {
    branch: associate.branch,
    sectionId: associate.section_id ?? "",
    patrolId: associate.patrol_id ?? "",
  };
  const [place, setPlace] = useState(current ?? EMPTY_PLACEMENT);
  const creating = !associate;
  const [familyRows, setFamilyRows] = useState<number[]>([]);
  const choices = familyChoices(relatives, familyAssociates);
  const [nextFamilyRow, setNextFamilyRow] = useState(0);
  const [registration, setRegistration] = useState<string>(associate?.registration ?? "provisorio");

  return (
    <ActionForm action={action} result={state} validate={placementIssues} className="grid gap-4">
      <RequiredNote />
      {associate && <input type="hidden" name="id" value={associate.id} />}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field id="associate-name" label="Nome" required>
          <Input
            id="associate-name"
            name="name"
            className="uppercase"
            required
            minLength={2}
            maxLength={120}
            defaultValue={associate?.name}
            autoComplete="off"
          />
        </Field>
        <Field
          id="associate-placement"
          label="Ramo, seção e equipe"
          required
          hint={
            creating
              ? "Adulto é só o ramo. Seção e equipe são opcionais: dá para completar depois, editando."
              : "Correções não entram no histórico. Para registrar uma passagem, use Mais ações na ficha."
          }
        >
          <PlacementSelect
            id="associate-placement"
            catalog={catalog}
            value={place}
            current={current}
            onValueChange={setPlace}
          />
          <PlacementFields value={place} />
        </Field>
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-3">
        <Field id="associate-birth" label="Nascimento">
          <Input
            id="associate-birth"
            name="birthDate"
            type="date"
            max={today}
            defaultValue={associate?.birth_date ?? ""}
            className="num"
          />
        </Field>
        <Field id="associate-promise" label="Promessa">
          <Input
            id="associate-promise"
            name="promiseDate"
            type="date"
            max={today}
            defaultValue={associate?.promise_date ?? ""}
            className="num"
          />
        </Field>
        <Field
          id="associate-joined"
          label="Entrada no grupo"
          hint={creating ? "Vazio = hoje no histórico, sem data de entrada." : undefined}
        >
          <Input
            id="associate-joined"
            name="joinedOn"
            type="date"
            max={today}
            defaultValue={associate?.joined_on ?? ""}
            className="num"
          />
        </Field>
      </div>
      {(!creating || !quick) && (
        <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <fieldset className="m-0 grid gap-1.5 border-0 p-0">
            <legend className="mb-1.5 text-xs font-medium">Registro</legend>
            <input type="hidden" name="registration" value={registration} />
            <RadioGroup
              value={registration}
              onValueChange={(value) => setRegistration(String(value))}
              className="grid gap-2 sm:grid-cols-2"
              aria-label="Registro"
            >
              {REGISTRATIONS.map((value) => (
                <FieldLabel
                  key={value}
                  htmlFor={`associate-registration-${value}`}
                  className="has-data-checked:border-primary"
                >
                  <ChoiceField orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>{registrationLabels[value]}</FieldTitle>
                      <FieldDescription>{REGISTRATION_HINTS[value]}</FieldDescription>
                    </FieldContent>
                    <RadioGroupItem value={value} id={`associate-registration-${value}`} />
                  </ChoiceField>
                </FieldLabel>
              ))}
            </RadioGroup>
          </fieldset>
          <Field
            id="associate-nickname"
            label="Apelido"
            hint={`Até ${NICKNAME_MAX} letras; usado em referências curtas nos relatórios, ex.: “Ver Manu”.`}
          >
            <Input
              id="associate-nickname"
              name="nickname"
              maxLength={NICKNAME_MAX}
              defaultValue={associate?.nickname ?? ""}
              autoComplete="off"
              placeholder="Ex.: Manu"
            />
          </Field>
        </div>
      )}
      {creating && !quick && place.branch && place.branch !== "adulto" && (
        <fieldset className="grid gap-3">
          <legend className="mb-2 text-sm font-semibold">Familiares</legend>
          {familyRows.map((row, index) => (
            <fieldset key={row} className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
              <legend className="px-1 text-xs font-medium">Familiar {index + 1}</legend>
              <input type="hidden" name="familyRow" value={row} />
              <FamilyPerson row={row} choices={choices} />
              <Field id={`family-kinship-${row}`} label="Parentesco">
                <select
                  className="h-9 rounded-md border bg-background px-2 text-sm"
                  id={`family-kinship-${row}`}
                  name={`familyKinship${row}`}
                  defaultValue="mae"
                >
                  <option value="mae">Mãe</option>
                  <option value="pai">Pai</option>
                  <option value="outro">Outro</option>
                </select>
              </Field>
              <Field id={`family-other-${row}`} label="Outro parentesco">
                <Input id={`family-other-${row}`} name={`familyOther${row}`} maxLength={60} />
              </Field>
              <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={`familyLegal${row}`} /> Responsável legal
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="familyFinancial" value={row} /> Responsável financeiro
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setFamilyRows((rows) => rows.filter((key) => key !== row))}
                >
                  Remover familiar {index + 1}
                </Button>
              </div>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            onClick={() => {
              setFamilyRows((rows) => [...rows, nextFamilyRow]);
              setNextFamilyRow((row) => row + 1);
            }}
          >
            Adicionar familiar
          </Button>
        </fieldset>
      )}
      <Field id="associate-notes" label="Observações">
        <Textarea id="associate-notes" name="notes" maxLength={500} rows={3} defaultValue={associate?.notes ?? ""} />
      </Field>
      <FormFooter sticky={quick && "mobile"}>
        <Link
          href={associate ? `/associados/${associate.id}` : quick ? "/rapido" : list}
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          Cancelar
        </Link>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Salvando…" : creating ? "Cadastrar associado" : "Salvar"}
        </Button>
      </FormFooter>
    </ActionForm>
  );
}

/** Familiar de uma linha: escolhe da lista (familiar ou associado) ou digita um nome novo; vai ao form como antes. */
function FamilyPerson({ row, choices }: { row: number; choices: FamilyChoice[] }) {
  const [value, setValue] = useState("");
  const [text, setText] = useState("");
  const kind = choices.find((c) => c.value === value)?.kind;
  return (
    <div className="grid gap-1.5 sm:col-span-2">
      <Label htmlFor={`family-person-${row}`}>Nome</Label>
      <CreatableCombobox
        id={`family-person-${row}`}
        value={value}
        text={text}
        onChange={(next) => {
          setValue(next.value);
          setText(next.text.slice(0, 120));
        }}
        options={choices.map(({ value, label }) => ({ value, label }))}
        createLabel="Cadastrar novo familiar"
        placeholder="Buscar ou digitar o nome completo…"
        inputClassName="[&_input]:uppercase [&_input::placeholder]:normal-case"
        aria-describedby={`family-person-hint-${row}`}
      />
      <input type="hidden" name={`familyExisting${row}`} value={value} />
      <input type="hidden" name={`familyName${row}`} value={value ? "" : text} />
      <p id={`family-person-hint-${row}`} className="m-0 text-xs text-muted-foreground">
        {value
          ? kind === "associado"
            ? "Associado do grupo: fica ligado ao cadastro dele."
            : "Familiar já cadastrado (de um irmão, por exemplo)."
          : text
            ? "Novo familiar: será cadastrado com este nome."
            : "Escolha da lista (familiar já cadastrado ou associado do grupo) ou digite o nome de alguém novo."}
      </p>
    </div>
  );
}
