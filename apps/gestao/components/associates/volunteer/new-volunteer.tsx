"use client";

import { useActionState, useMemo, useState } from "react";
import { IconInfoCircle } from "@tabler/icons-react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Alert, AlertDescription } from "@geas/ui/components/alert";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { DateInput } from "@geas/ui/components/date-input";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionCombobox, OptionSelect } from "@geas/ui/components/option-controls";
import { WizardFooter, WizardPanel, WizardSteps } from "@geas/ui/components/wizard";
import { upperCaseName } from "@geas/ui/lib/text";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { startVolunteer } from "@/app/(associados)/associados/voluntarios/actions";
import {
  CheckList,
  CheckRow,
  ChoiceGroup,
  SpeechNotes,
  StepBody,
  StepMeta,
} from "@/components/associates/enrollment/parts";
import { LastListLink } from "@/components/shell/last-list";
import { useToday } from "@/components/shell/use-today";
import { normalizeName, sameAsPerson } from "@/lib/associates/enrollment";
import { branchLabels, type ScoutBranch } from "@/lib/associates/model";
import {
  isNewPerson,
  originOfPerson,
  VOLUNTEER_FINISH,
  VOLUNTEER_ORIGINS,
  volunteerOriginHints,
  volunteerOriginLabels,
  volunteerSteps,
  type VolunteerOrigin,
} from "@/lib/associates/volunteer";
import { dateBR } from "@/lib/format";
import { kindOptions } from "./volunteer-forms";

type Person = { id: string; name: string; birth_date: string | null; active: boolean; branch: ScoutBranch };

/** Entrevista do POP 03: quem é, a função pretendida e a data. "Guardar" abre o andamento, retomável desde aqui. */
export function NewVolunteerWizard({
  today: serverToday,
  people,
  quarantined,
}: {
  today: string;
  people: Person[];
  quarantined: string[];
}) {
  const today = useToday(serverToday);
  const [origin, setOrigin] = useState<VolunteerOrigin>("novo");
  const [associateId, setAssociateId] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState("");
  const [checks, setChecks] = useState<Set<string>>(new Set());
  const [state, action, saving] = useActionState(startVolunteer, {} as ActionResult);
  useActionToast(state);

  const steps = volunteerSteps(origin);
  const step = steps[0]!;
  const fresh = isNewPerson(origin);
  const candidates = people.filter((person) => originOfPerson(person) === origin);
  const matches = useMemo(() => {
    if (!fresh || normalizeName(name).length < 3) return [];
    return people.filter((person) => sameAsPerson({ name, birth: null }, person)).slice(0, 5);
  }, [fresh, name, people]);
  const inQuarantine = fresh && quarantined.some((q) => normalizeName(q) === normalizeName(name));

  return (
    <div className="grid gap-5">
      <WizardSteps
        steps={[...steps.map(({ id, label }) => ({ id, label })), { id: VOLUNTEER_FINISH, label: "Conclusão" }]}
        current={step.id}
        label="Passos da inscrição do voluntário"
      />
      <ActionForm action={action} result={state} className="contents">
        <input type="hidden" name="origin" value={origin} />
        <input type="hidden" name="associateId" value={fresh ? "" : associateId} />
        <input type="hidden" name="kind" value={kind} />
        {[...checks].map((key) => (
          <input key={key} type="hidden" name="check" value={key} />
        ))}
        <WizardPanel title={step.title} description={<StepMeta code="POP 03" pop={step.pop} roles={step.roles} />}>
          <StepBody
            speech={<SpeechNotes items={step.speech} />}
            checks={
              <CheckList label="Assinalar">
                {step.checks.map((check) => (
                  <CheckRow
                    key={check.key}
                    idPrefix="voluntario"
                    check={check}
                    checked={checks.has(check.key)}
                    onCheckedChange={(on) =>
                      setChecks((current) => {
                        const next = new Set(current);
                        if (on) next.add(check.key);
                        else next.delete(check.key);
                        return next;
                      })
                    }
                  />
                ))}
              </CheckList>
            }
          >
            <ChoiceGroup
              legend="Situação"
              value={origin}
              onChange={(value) => {
                setOrigin(value as VolunteerOrigin);
                setAssociateId("");
              }}
              options={VOLUNTEER_ORIGINS.map((value) => ({
                value,
                title: volunteerOriginLabels[value],
                hint: volunteerOriginHints[value],
              }))}
              columns={2}
            />
            <div className="grid items-start gap-x-2 gap-y-3 sm:grid-cols-3">
              {fresh ? (
                <div className="grid gap-1.5 sm:col-span-3">
                  <Label htmlFor="volunteer-name">Nome completo</Label>
                  <Input
                    id="volunteer-name"
                    name="name"
                    className="uppercase"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    autoComplete="off"
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
              ) : (
                <div className="grid gap-1.5 sm:col-span-3">
                  <Label htmlFor="volunteer-person">Cadastro no grupo</Label>
                  <OptionCombobox
                    id="volunteer-person"
                    value={associateId}
                    onValueChange={setAssociateId}
                    options={candidates.map((person) => ({
                      value: person.id,
                      label: upperCaseName(person.name),
                      detail: origin === "retorno" ? branchLabels[person.branch] : undefined,
                    }))}
                    placeholder="Buscar pelo nome…"
                  />
                </div>
              )}
              <div className="grid gap-1.5">
                <Label htmlFor="volunteer-intended">Função pretendida (opcional)</Label>
                <OptionSelect
                  id="volunteer-intended"
                  value={kind}
                  onValueChange={setKind}
                  options={kindOptions}
                  emptyLabel="A definir"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="volunteer-intended-title">Cargo (opcional)</Label>
                <Input id="volunteer-intended-title" name="title" maxLength={80} autoComplete="off" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="volunteer-interview">Data da entrevista</Label>
                <DateInput id="volunteer-interview" name="interviewOn" required max={today} defaultValue={today} />
              </div>
            </div>
            {matches.map((person) => {
              const existing = originOfPerson(person);
              return (
                <Alert key={person.id}>
                  <IconInfoCircle aria-hidden />
                  <AlertDescription className="grid gap-2">
                    <span>
                      {upperCaseName(person.name)}
                      {person.birth_date ? ` (nascimento em ${dateBR(person.birth_date)})` : ""}{" "}
                      {person.active ? "já é associado" : "já foi do grupo"} ({branchLabels[person.branch]}).
                    </span>
                    {existing && (
                      <span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setOrigin(existing);
                            setAssociateId(person.id);
                          }}
                        >
                          É a mesma pessoa: usar este cadastro
                        </Button>
                      </span>
                    )}
                  </AlertDescription>
                </Alert>
              );
            })}
            {inQuarantine && (
              <Alert>
                <IconInfoCircle aria-hidden />
                <AlertDescription>
                  Há um cadastro com este nome em Excluídos (quarentena). Se for a mesma pessoa, peça a quem exclui
                  cadastros para restaurá-lo em vez de cadastrar de novo.
                </AlertDescription>
              </Alert>
            )}
            {fresh && (
              <p className="m-0 text-sm text-muted-foreground">
                Guardamos só o nome e o andamento. Quem não seguir é apagado.
              </p>
            )}
          </StepBody>
        </WizardPanel>
        <WizardFooter
          back={
            <LastListLink scope="associados" className={buttonVariants({ variant: "ghost", size: "lg" })}>
              Cancelar
            </LastListLink>
          }
        >
          <Button type="submit" size="lg" disabled={saving || (!fresh && !associateId)}>
            {saving ? "Guardando…" : "Guardar e continuar"}
          </Button>
        </WizardFooter>
      </ActionForm>
    </div>
  );
}
