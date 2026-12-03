"use client";

import { Fragment, useActionState, useState } from "react";
import { IconCheck, IconPlus } from "@tabler/icons-react";
import {
  createPatrol,
  createSection,
  deleteSection,
  updateSectionOrPatrol,
} from "@/app/(associados)/associados/configuracoes/secoes/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { sectionLinkItems, type SectionDeletePreview, type SectionFunctionsMode } from "@/lib/associates/section-links";
import { Field, FieldContent, FieldDescription, FieldLabel, FieldTitle } from "@geas/ui/components/field";
import { RadioGroup, RadioGroupItem } from "@geas/ui/components/radio-group";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import {
  branchLabels,
  hasPatrols,
  SCOUT_BRANCHES,
  SECTION_BRANCHES,
  type PatrolItem,
  type SectionItem,
} from "@/lib/associates/model";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { Badge } from "@geas/ui/components/badge";
import { cn } from "@geas/ui/lib/utils";
import { ActionForm } from "@geas/ui/components/action-form";

const initial: ActionResult = {};
// Adulto não tem seção: só os ramos com seções entram aqui
const branchOptions = SECTION_BRANCHES.map((value) => ({ value, label: branchLabels[value] }));

/**
 * Cadastro Ramo › Seção › Equipe: seções por ramo; equipes (patrulhas, matilhas) só nos ramos que se dividem.
 * Sem `canEdit` (consulta), só a lista.
 */
export function SectionsManager({
  sections,
  patrols,
  counts,
  canEdit,
  deletePreview,
}: {
  sections: SectionItem[];
  patrols: PatrolItem[];
  /** Para Editores: o que cada seção leva ao ser excluída e as marcas descartadas por destino. */
  deletePreview?: SectionDeletePreview;
  /** Jovens ativos por seção e por equipe; escotistas ativos por seção (id → quantidade). */
  counts: { youth: Record<string, number>; scouters: Record<string, number> };
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState(createSection, initial);
  const [branch, setBranch] = useState("");
  useActionToast(state);
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base", numeric: true });
  const branches = SCOUT_BRANCHES.map((b) => ({
    branch: b,
    sections: sections.filter((s) => s.branch === b).sort(byName),
  })).filter((g) => g.sections.length > 0);

  return (
    <SectionCard aria-labelledby="sections-title">
      <SectionHeader title="Seções e equipes" titleId="sections-title">
        <SectionCount>
          {sections.filter((s) => s.active).length}{" "}
          {sections.filter((s) => s.active).length === 1 ? "seção ativa" : "seções ativas"}
        </SectionCount>
      </SectionHeader>
      {canEdit && (
        <ActionForm
          action={action}
          result={state}
          className="grid gap-3 border-b p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-end"
        >
          <div className="grid gap-1.5">
            <Label htmlFor="section-branch">Ramo</Label>
            <OptionSelect id="section-branch" value={branch} onValueChange={setBranch} options={branchOptions} />
            <input type="hidden" name="branch" value={branch} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="section-name">Nova seção</Label>
            <Input
              id="section-name"
              name="name"
              maxLength={60}
              required
              minLength={2}
              placeholder="Ex.: Alcateia Seeonee"
            />
          </div>
          <Button type="submit" disabled={pending || !branch}>
            <IconPlus data-icon="inline-start" /> Adicionar seção
          </Button>
        </ActionForm>
      )}
      {branches.length === 0 ? (
        <p className="m-0 px-4 py-4 text-center text-xs text-muted-foreground">
          Nenhuma seção cadastrada. Comece pelo ramo e o nome da seção.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[560px]">
            <TableCaption className="sr-only">Seções e equipes por ramo</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Nome</TableHead>
                <TableHead className={cn("w-24 text-right")}>Jovens</TableHead>
                <TableHead className={cn("w-24 text-right")}>Escotistas</TableHead>
                <TableHead className={cn("w-24")}>Status</TableHead>
                {canEdit && (
                  <TableHead className={cn("w-56")}>
                    <span className="sr-only">Ações</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {branches.map((group) => (
                <Fragment key={group.branch}>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead scope="colgroup" colSpan={canEdit ? 5 : 4} className="h-7 px-3 text-xs font-semibold">
                      {branchLabels[group.branch]}
                    </TableHead>
                  </TableRow>
                  {group.sections.map((section) => (
                    <Fragment key={section.id}>
                      <NameRow
                        kind="section"
                        item={section}
                        count={counts.youth[section.id] ?? 0}
                        scouters={counts.scouters[section.id] ?? 0}
                        canEdit={canEdit}
                        remove={
                          deletePreview && (
                            <DeleteSectionButton
                              section={section}
                              preview={deletePreview}
                              targets={sections
                                .filter((t) => t.branch === section.branch && t.active && t.id !== section.id)
                                .sort(byName)}
                            />
                          )
                        }
                      />
                      {patrols
                        .filter((p) => p.sectionId === section.id)
                        .sort(byName)
                        .map((patrol) => (
                          <NameRow
                            key={patrol.id}
                            kind="patrol"
                            item={patrol}
                            count={counts.youth[patrol.id] ?? 0}
                            sectionName={section.name}
                            canEdit={canEdit}
                          />
                        ))}
                      {canEdit && section.active && hasPatrols(section.branch) && <NewPatrolRow section={section} />}
                    </Fragment>
                  ))}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </SectionCard>
  );
}

/** Linha de seção ou equipe; quem edita renomeia (✓) e inativa/reativa. A coluna "Nome" é o rótulo visível. Escotistas só na seção. */
function NameRow({
  kind,
  item,
  count,
  scouters,
  sectionName,
  canEdit,
  remove,
}: {
  kind: "section" | "patrol";
  item: { id: string; name: string; active: boolean };
  count: number;
  scouters?: number;
  sectionName?: string;
  canEdit: boolean;
  remove?: React.ReactNode;
}) {
  if (!canEdit)
    return (
      <TableRow className={cn(!item.active && "text-muted-foreground")}>
        <TableCell className={cn(kind === "patrol" ? "pl-10" : "font-medium")}>
          {kind === "patrol" && (
            <span aria-hidden className="mr-2 text-muted-foreground">
              ›
            </span>
          )}
          {item.name}
        </TableCell>
        <TableCell className="text-right num">{count}</TableCell>
        <TableCell className="text-right num">{scouters}</TableCell>
        <TableCell>
          <StatusPill active={item.active} />
        </TableCell>
      </TableRow>
    );
  return (
    <EditableNameRow
      kind={kind}
      item={item}
      count={count}
      scouters={scouters}
      sectionName={sectionName}
      remove={remove}
    />
  );
}

const StatusPill = ({ active }: { active: boolean }) => (
  <Badge size="md" variant={active ? "success" : "muted"}>
    {active ? "Ativa" : "Inativa"}
  </Badge>
);

function EditableNameRow({
  kind,
  item,
  count,
  scouters,
  sectionName,
  remove,
}: {
  kind: "section" | "patrol";
  item: { id: string; name: string; active: boolean };
  count: number;
  scouters?: number;
  sectionName?: string;
  remove?: React.ReactNode;
}) {
  const [state, save, saving] = useActionState(updateSectionOrPatrol, initial);
  const [toggleState, toggle, toggling] = useActionState(updateSectionOrPatrol, initial);
  useActionToast(state);
  useActionToast(toggleState);
  const formId = `${kind}-${item.id}`;
  const label = kind === "section" ? `Nome da seção ${item.name}` : `Nome da equipe ${item.name} (${sectionName})`;
  return (
    <TableRow className={cn(!item.active && "text-muted-foreground")}>
      <TableCell className={cn(kind === "patrol" && "pl-10")}>
        <ActionForm id={formId} action={save} result={state}>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={item.id} />
        </ActionForm>
        <div className="flex items-center gap-2">
          {kind === "patrol" && (
            <span aria-hidden className="text-muted-foreground">
              ›
            </span>
          )}
          <Label className="sr-only" htmlFor={`${formId}-name`}>
            {label}
          </Label>
          <Input
            form={formId}
            id={`${formId}-name`}
            name="name"
            defaultValue={item.name}
            maxLength={60}
            required
            minLength={2}
            className={cn("max-w-80", kind === "section" && "font-medium")}
          />
        </div>
      </TableCell>
      <TableCell className="text-right num">{count}</TableCell>
      <TableCell className="text-right num">{scouters}</TableCell>
      <TableCell>
        <StatusPill active={item.active} />
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1.5">
          <Button
            form={formId}
            type="submit"
            variant="ghost"
            size="icon-sm"
            aria-label={`Salvar ${item.name}`}
            disabled={saving}
          >
            <IconCheck />
          </Button>
          <form action={toggle}>
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="name" value={item.name} />
            <input type="hidden" name="active" value={String(!item.active)} />
            <Button type="submit" variant="outline" size="sm" disabled={toggling}>
              {item.active ? "Inativar" : "Reativar"}
            </Button>
          </form>
          {remove}
        </div>
      </TableCell>
    </TableRow>
  );
}

/** Última linha de cada seção ativa que se divide: cadastrar uma equipe nela. */
function NewPatrolRow({ section }: { section: SectionItem }) {
  const [state, action, pending] = useActionState(createPatrol, initial);
  useActionToast(state);
  const formId = `new-patrol-${section.id}`;
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell className="pl-10">
        <ActionForm id={formId} action={action} result={state}>
          <input type="hidden" name="sectionId" value={section.id} />
        </ActionForm>
        <div className="flex items-center gap-2">
          <span aria-hidden className="text-muted-foreground">
            +
          </span>
          <Label className="sr-only" htmlFor={`${formId}-name`}>
            Nova equipe em {section.name}
          </Label>
          <Input
            form={formId}
            id={`${formId}-name`}
            name="name"
            maxLength={60}
            required
            minLength={2}
            placeholder="Nova equipe (opcional), ex.: Patrulha Lobo"
            className="max-w-80"
          />
        </div>
      </TableCell>
      <TableCell colSpan={3} />
      <TableCell>
        <Button form={formId} type="submit" variant="outline" size="sm" disabled={pending}>
          <IconPlus data-icon="inline-start" /> Equipe
        </Button>
      </TableCell>
    </TableRow>
  );
}

/**
 * Excluir seção (049): sem vínculos, só confirma; com vínculos, escolhe a seção do mesmo ramo que recebe tudo e vê
 * o que vai junto (e quantas marcas das Ações se perdem por já existirem no destino).
 */
function DeleteSectionButton({
  section,
  preview,
  targets,
}: {
  section: SectionItem;
  preview: SectionDeletePreview;
  targets: SectionItem[];
}) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [functions, setFunctions] = useState<SectionFunctionsMode | "">("");
  const items = sectionLinkItems(preview.links[section.id]);
  // Quem ficaria com duas funções na seção de destino: a exclusão pergunta o que fazer.
  const doubled = target ? (preview.function_conflicts[`${section.id}:${target}`] ?? []) : [];
  const needsTarget = items.length > 0;
  const discarded = target ? (preview.conflicts[`${section.id}:${target}`] ?? 0) : 0;
  const targetName = targets.find((t) => t.id === target)?.name;
  const fieldId = `section-${section.id}-target`;
  return (
    <>
      <Button type="button" variant="destructive" size="sm" onClick={() => setOpen(true)}>
        Excluir
      </Button>
      {open && (
        <ActionDialog
          open
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) {
              setTarget("");
              setFunctions("");
            }
          }}
          title={`Excluir ${section.name}?`}
          description={
            needsTarget
              ? `A seção tem vínculos. Eles passam para a seção escolhida, do ramo ${branchLabels[section.branch]}.`
              : "A seção não tem nenhum vínculo e será apagada."
          }
          action={deleteSection}
          submitLabel="Excluir seção"
          destructive
          submitDisabled={(needsTarget && !target) || (doubled.length > 0 && !functions)}
          hidden={{
            id: section.id,
            name: section.name,
            ...(target ? { targetId: target } : {}),
            ...(doubled.length > 0 && functions ? { functions } : {}),
          }}
        >
          {needsTarget ? (
            targets.length === 0 ? (
              <p className="m-0 text-sm text-destructive sm:col-span-2">
                Não há outra seção ativa do ramo {branchLabels[section.branch]} para receber os vínculos. Cadastre ou
                reative uma antes.
              </p>
            ) : (
              <>
                <div className="grid content-start gap-1.5">
                  <Label htmlFor={fieldId}>Transferir para</Label>
                  <OptionSelect
                    id={fieldId}
                    value={target}
                    onValueChange={setTarget}
                    options={targets.map((t) => ({ value: t.id, label: t.name }))}
                  />
                </div>
                <div className="grid gap-1 text-sm sm:col-span-2">
                  <p className="m-0 font-medium">{targetName ? `Vai para ${targetName}:` : "Vai junto:"}</p>
                  <ul className="m-0 grid list-disc gap-0.5 pl-5 text-muted-foreground">
                    {items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  {doubled.length > 0 && (
                    <fieldset className="m-0 mt-2 grid gap-1.5 border-0 p-0">
                      <legend className="mb-1.5 text-sm font-medium">
                        {doubled.length === 1
                          ? `${doubled[0]} já tem função em ${targetName} e ficaria com duas.`
                          : `${doubled.join(", ")} já têm função em ${targetName} e ficariam com duas.`}
                      </legend>
                      <RadioGroup
                        value={functions}
                        onValueChange={(next) => setFunctions(next as SectionFunctionsMode)}
                        aria-label="Funções repetidas"
                        className="grid gap-2 sm:grid-cols-2"
                      >
                        {(
                          [
                            [
                              "anterior",
                              "Só a anterior",
                              `Fica a função que já está em ${targetName}; a que vem desta seção é removida.`,
                            ],
                            ["ambas", "Manter as duas", `As duas funções ficam em ${targetName}.`],
                          ] as const
                        ).map(([value, title, help]) => (
                          <FieldLabel
                            key={value}
                            htmlFor={`${fieldId}-functions-${value}`}
                            className="has-data-checked:border-primary"
                          >
                            <Field orientation="horizontal">
                              <FieldContent>
                                <FieldTitle>{title}</FieldTitle>
                                <FieldDescription>{help}</FieldDescription>
                              </FieldContent>
                              <RadioGroupItem value={value} id={`${fieldId}-functions-${value}`} />
                            </Field>
                          </FieldLabel>
                        ))}
                      </RadioGroup>
                    </fieldset>
                  )}
                  {discarded > 0 && (
                    <p className="m-0 mt-1 text-caution">
                      {discarded} {discarded === 1 ? "marca" : "marcas"} das Ações{" "}
                      {discarded === 1 ? "será descartada" : "serão descartadas"}: {targetName} já tem marca no mesmo
                      período, e fica a dela.
                    </p>
                  )}
                </div>
              </>
            )
          ) : (
            <span className="sr-only">Confirme para excluir.</span>
          )}
        </ActionDialog>
      )}
    </>
  );
}
