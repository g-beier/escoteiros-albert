"use client";

import { upperCaseName } from "@geas/ui/lib/text";
import { createContext, useContext, useState, type ReactNode } from "react";
import { IconArrowsExchange, IconChecks, IconLogout2, IconX } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { Textarea } from "@geas/ui/components/textarea";
import { useFieldError } from "@geas/ui/components/action-form";
import { editAssociatesBulk } from "@/app/(associados)/associados/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { branchLabels, hasSections, patrolChoices, sectionChoices, type ScoutBranch } from "@/lib/associates/model";
import type { Catalog } from "@/lib/server/associates/sections";

type Person = { id: string; name: string; branch: ScoutBranch; pendingReview: boolean };
type Operation = "placement" | "leave" | "review";

const Selection = createContext<{
  ids: ReadonlySet<string>;
  toggle: (id: string, checked: boolean) => void;
  toggleAll: (checked: boolean) => void;
  toggleMany: (ids: readonly string[], checked: boolean) => void;
  count: number;
} | null>(null);

export function AssociateBulkEdit({
  people,
  catalog,
  today,
  children,
}: {
  people: Person[];
  catalog: Catalog;
  today: string;
  children: ReactNode;
}) {
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [operation, setOperation] = useState<Operation | null>(null);
  const selected = people.filter((person) => checked.has(person.id));
  const ids = new Set(selected.map((person) => person.id));
  const branch = selected[0]?.branch;
  const canPlace = Boolean(branch && hasSections(branch) && selected.every((person) => person.branch === branch));
  const pending = selected.filter((person) => person.pendingReview);
  const targets = operation === "review" ? pending : selected;

  return (
    <Selection.Provider
      value={{
        ids,
        count: people.length,
        toggle: (id, on) =>
          setChecked((current) => {
            const next = new Set(current);
            if (on) next.add(id);
            else next.delete(id);
            return next;
          }),
        toggleAll: (on) => setChecked(on ? new Set(people.map((person) => person.id)) : new Set()),
        toggleMany: (many, on) =>
          setChecked((current) => {
            const next = new Set(current);
            for (const id of many) {
              if (on) next.add(id);
              else next.delete(id);
            }
            return next;
          }),
      }}
    >
      {children}
      {ids.size > 0 && (
        <>
          <div aria-hidden className="h-40 sm:h-24" />
          <section
            aria-label="Ações com os associados selecionados"
            className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-4xl flex-wrap items-center gap-x-3 gap-y-2 surface px-3 py-2 shadow-lg"
          >
            <div className="flex shrink-0 items-center gap-1">
              <Button
                size="icon-lg"
                variant="ghost"
                onClick={() => setChecked(new Set())}
                aria-label="Limpar seleção"
                title="Limpar seleção"
              >
                <IconX aria-hidden />
              </Button>
              <span className="text-sm font-semibold whitespace-nowrap" aria-live="polite">
                {ids.size} {ids.size === 1 ? "associado selecionado" : "associados selecionados"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <Button size="lg" variant="outline" disabled={!canPlace} onClick={() => setOperation("placement")}>
                <IconArrowsExchange data-icon="inline-start" aria-hidden /> Alterar seção ou equipe
              </Button>
              {pending.length > 0 && (
                <Button size="lg" variant="outline" onClick={() => setOperation("review")}>
                  <IconChecks data-icon="inline-start" aria-hidden /> Marcar revisados
                </Button>
              )}
              <Button size="lg" variant="outline" onClick={() => setOperation("leave")}>
                <IconLogout2 data-icon="inline-start" aria-hidden /> Desligar
              </Button>
            </div>
            {!canPlace && (
              <p className="m-0 basis-full text-xs text-muted-foreground">
                Para alterar seção ou equipe, selecione jovens do mesmo ramo.
              </p>
            )}
          </section>
        </>
      )}
      {operation && targets.length > 0 && (
        <ActionDialog
          key={operation}
          open
          onOpenChange={(open) => {
            if (!open) setOperation(null);
          }}
          title={
            operation === "placement"
              ? "Alterar seção ou equipe"
              : operation === "leave"
                ? "Desligar associados"
                : "Marcar cadastros como revisados"
          }
          description={
            operation === "placement"
              ? "A seção e a equipe escolhidas serão aplicadas aos cadastros selecionados."
              : operation === "leave"
                ? "O desligamento será registrado no histórico de cada associado, na data informada."
                : "Os cadastros pendentes selecionados sairão da fila de revisão."
          }
          action={async (previous, data) => {
            const result = await editAssociatesBulk(previous, data);
            if (result.success) setChecked(new Set());
            return result;
          }}
          submitLabel={
            operation === "placement"
              ? "Salvar alterações"
              : operation === "leave"
                ? "Confirmar desligamento"
                : "Marcar como revisados"
          }
          hidden={{ operation }}
          destructive={operation === "leave"}
        >
          {targets.map((person) => (
            <input key={person.id} type="hidden" name="associateId" value={person.id} />
          ))}
          <details className="sm:col-span-2">
            <summary className="cursor-pointer text-sm font-medium">
              {targets.length} {targets.length === 1 ? "associado selecionado" : "associados selecionados"}
            </summary>
            <ul className="mt-2 max-h-32 overflow-y-auto pl-5 text-sm">
              {targets.map((person) => (
                <li key={person.id}>{upperCaseName(person.name)}</li>
              ))}
            </ul>
          </details>
          {operation === "placement" && branch && <BulkPlacement branch={branch} catalog={catalog} />}
          {operation === "leave" && (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="bulk-leave-date">Data do desligamento</Label>
                <Input id="bulk-leave-date" name="date" type="date" defaultValue={today} max={today} required />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="bulk-leave-reason">Motivo (opcional)</Label>
                <Textarea id="bulk-leave-reason" name="reason" maxLength={120} rows={2} />
              </div>
            </>
          )}
        </ActionDialog>
      )}
    </Selection.Provider>
  );
}

function BulkPlacement({ branch, catalog }: { branch: ScoutBranch; catalog: Catalog }) {
  const [sectionId, setSectionId] = useState("");
  const [patrolId, setPatrolId] = useState("");
  const sections = sectionChoices(catalog.sections, branch);
  const patrols = patrolChoices(catalog.patrols, sectionId);
  const { error, clear } = useFieldError("sectionId");

  return (
    <>
      <input type="hidden" name="sectionId" value={sectionId} />
      <input type="hidden" name="patrolId" value={patrolId} />
      <div className="grid gap-1.5" data-field="sectionId" data-field-managed>
        <Label htmlFor="bulk-section">Seção · {branchLabels[branch]}</Label>
        <OptionSelect
          id="bulk-section"
          value={sectionId}
          placeholder="Escolha a seção"
          options={[
            ...sections.map(({ id, name }) => ({ value: id, label: name })),
            { value: "none", label: "Sem seção" },
          ]}
          invalid={Boolean(error)}
          aria-describedby={error ? "bulk-section-error" : undefined}
          onValueChange={(value) => {
            setSectionId(value);
            setPatrolId("");
            clear();
          }}
        />
        {error && (
          <p id="bulk-section-error" className="m-0 text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
      {patrols.length > 0 && (
        <div className="grid gap-1.5">
          <Label htmlFor="bulk-patrol">Equipe</Label>
          <OptionSelect
            id="bulk-patrol"
            value={patrolId}
            emptyLabel="Sem equipe"
            options={patrols.map(({ id, name }) => ({ value: id, label: name }))}
            onValueChange={setPatrolId}
          />
        </div>
      )}
      <p className="m-0 text-xs text-muted-foreground sm:col-span-2">
        A equipe anterior será substituída. Se nenhuma equipe for escolhida, os associados ficarão sem equipe.
      </p>
    </>
  );
}

export function AssociateSelectAll() {
  const selection = useContext(Selection);
  if (!selection) return null;
  const checked = selection.count > 0 && selection.ids.size === selection.count;
  return (
    <Checkbox
      aria-label="Selecionar todos os associados ativos desta lista"
      checked={checked}
      indeterminate={!checked && selection.ids.size > 0}
      disabled={selection.count === 0}
      onCheckedChange={(on) => selection.toggleAll(on === true)}
    />
  );
}

/** Seleciona ou limpa um bloco da lista (um cartão): `ids` = associados ativos dele. */
export function AssociateSelectGroup({ ids, label }: { ids: readonly string[]; label: string }) {
  const selection = useContext(Selection);
  if (!selection) return null;
  const marked = ids.filter((id) => selection.ids.has(id)).length;
  const checked = ids.length > 0 && marked === ids.length;
  return (
    <Checkbox
      aria-label={`Selecionar todos de ${label}`}
      checked={checked}
      indeterminate={!checked && marked > 0}
      disabled={ids.length === 0}
      onCheckedChange={(on) => selection.toggleMany(ids, on === true)}
    />
  );
}

export function AssociateSelect({ id, name }: { id: string; name: string }) {
  const selection = useContext(Selection);
  if (!selection) return null;
  return (
    <Checkbox
      aria-label={`Selecionar ${upperCaseName(name)}`}
      checked={selection.ids.has(id)}
      onCheckedChange={(on) => selection.toggle(id, on === true)}
    />
  );
}
