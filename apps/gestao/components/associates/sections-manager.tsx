"use client";

import { Fragment, useState } from "react";
import { IconPlus } from "@tabler/icons-react";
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
  SECTION_CAPACITY,
  SECTION_BRANCHES,
  type PatrolItem,
  type SectionItem,
} from "@/lib/associates/model";
import { EmptyState } from "@geas/ui/components/empty-state";
import { cn } from "@geas/ui/lib/utils";
import { RowContextMenu } from "@/components/shell/row-actions";
import { ActiveBadge, catalogActionGroups, CatalogRowActions, useCatalogCommand } from "@/components/shell/catalog-row";
// Adulto não tem seção: só os ramos com seções entram aqui
const branchOptions = SECTION_BRANCHES.map((value) => ({ value, label: branchLabels[value] }));

/** O que o diálogo de cadastro está fazendo: seção nova, equipe nova numa seção, ou renomear uma das duas. */
type Editing =
  | { kind: "new-section" }
  | { kind: "new-patrol"; section: SectionItem }
  | { kind: "section" | "patrol"; item: { id: string; name: string }; sectionName?: string };

/**
 * Cadastro Ramo › Seção › Equipe: seções por ramo; equipes (patrulhas, matilhas) só nos ramos que se dividem. Mesmo
 * jeito dos outros cadastros: "Nova seção" no cabeçalho, lápis para renomear e ⋯ (ou clique direito) com Nova equipe,
 * Inativar/Reativar e Excluir. Sem `canEdit` (consulta), só a lista.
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
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<SectionItem | null>(null);
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base", numeric: true });
  const branches = SCOUT_BRANCHES.map((b) => ({
    branch: b,
    sections: sections.filter((s) => s.branch === b).sort(byName),
  })).filter((g) => g.sections.length > 0);
  const columns = canEdit ? 5 : 4;

  return (
    <SectionCard aria-labelledby="sections-title">
      <SectionHeader title="Seções e equipes" titleId="sections-title">
        <SectionCount>
          {sections.filter((s) => s.active).length}{" "}
          {sections.filter((s) => s.active).length === 1 ? "seção ativa" : "seções ativas"}
        </SectionCount>
        {canEdit && (
          <Button onClick={() => setEditing({ kind: "new-section" })}>
            <IconPlus data-icon="inline-start" /> Nova seção
          </Button>
        )}
      </SectionHeader>
      {branches.length === 0 ? (
        <EmptyState title="Nenhuma seção cadastrada ainda." />
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[560px]">
            <TableCaption className="sr-only">Seções e equipes por ramo</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Nome</TableHead>
                <TableHead className="w-24 text-right">Jovens</TableHead>
                <TableHead className="w-24 text-right">Escotistas</TableHead>
                <TableHead className="w-24">Status</TableHead>
                {canEdit && (
                  <TableHead className="w-20">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {branches.map((group) => (
                <Fragment key={group.branch}>
                  <TableRow className="hover:bg-transparent">
                    <TableHead
                      scope="colgroup"
                      colSpan={columns}
                      className="h-7 bg-muted/50 px-3 text-xs font-semibold"
                    >
                      {branchLabels[group.branch]}
                    </TableHead>
                  </TableRow>
                  {group.sections.map((section) => (
                    <Fragment key={section.id}>
                      <NameRow
                        kind="section"
                        item={section}
                        count={counts.youth[section.id] ?? 0}
                        capacity={SECTION_CAPACITY[group.branch]}
                        scouters={counts.scouters[section.id] ?? 0}
                        canEdit={canEdit}
                        onEdit={() => setEditing({ kind: "section", item: section })}
                        onAddPatrol={
                          section.active && hasPatrols(section.branch)
                            ? () => setEditing({ kind: "new-patrol", section })
                            : undefined
                        }
                        onDelete={deletePreview ? () => setDeleting(section) : undefined}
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
                            onEdit={() => setEditing({ kind: "patrol", item: patrol, sectionName: section.name })}
                          />
                        ))}
                    </Fragment>
                  ))}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {canEdit && editing && <NameDialog editing={editing} onClose={() => setEditing(null)} />}
      {deleting && deletePreview && (
        <DeleteSectionDialog
          section={deleting}
          preview={deletePreview}
          targets={sections
            .filter((t) => t.branch === deleting.branch && t.active && t.id !== deleting.id)
            .sort(byName)}
          onClose={() => setDeleting(null)}
        />
      )}
    </SectionCard>
  );
}

/** Linha de seção ou equipe. Escotistas só na seção. */
function NameRow({
  kind,
  item,
  count,
  capacity,
  scouters,
  sectionName,
  canEdit,
  onEdit,
  onAddPatrol,
  onDelete,
}: {
  kind: "section" | "patrol";
  item: { id: string; name: string; active: boolean };
  count: number;
  /** Limite de jovens da seção (SECTION_CAPACITY); nulo sem limite. */
  capacity?: number | null;
  scouters?: number;
  sectionName?: string;
  canEdit: boolean;
  onEdit: () => void;
  onAddPatrol?: () => void;
  onDelete?: () => void;
}) {
  const [run, pending] = useCatalogCommand();
  const toggle = () => {
    const data = new FormData();
    data.set("kind", kind);
    data.set("id", item.id);
    data.set("name", item.name);
    data.set("active", String(!item.active));
    run(() => updateSectionOrPatrol({}, data));
  };
  const name = kind === "patrol" ? `${item.name} (${sectionName})` : item.name;
  const groups = canEdit
    ? catalogActionGroups({
        onEdit,
        extra: [onAddPatrol && { label: "Nova equipe…", onSelect: onAddPatrol }],
        active: item.active,
        busy: pending,
        onToggle: toggle,
        onDelete,
      })
    : [];
  return (
    <RowContextMenu groups={groups} render={<TableRow className={cn(!item.active && "text-muted-foreground")} />}>
      <TableCell className={cn(kind === "patrol" ? "pl-8" : "font-medium")}>
        {kind === "patrol" && (
          <span aria-hidden className="mr-2 text-muted-foreground">
            ›
          </span>
        )}
        <span data-copy>{item.name}</span>
      </TableCell>
      <TableCell
        className={cn("text-right num", capacity != null && count >= capacity && "font-semibold text-destructive")}
        title={capacity != null ? `${count} de ${capacity} vagas${count >= capacity ? " (lotada)" : ""}` : undefined}
      >
        {capacity != null ? `${count}/${capacity}` : count}
      </TableCell>
      <TableCell className="text-right num">{scouters}</TableCell>
      <TableCell>
        <ActiveBadge active={item.active} />
      </TableCell>
      {canEdit && (
        <TableCell>
          <CatalogRowActions name={name} groups={groups} onEdit={onEdit} />
        </TableCell>
      )}
    </RowContextMenu>
  );
}

/** Diálogo de nome: seção nova (com o ramo), equipe nova numa seção ou renomear. */
function NameDialog({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const [branch, setBranch] = useState("");
  const onOpenChange = (open: boolean) => {
    if (!open) onClose();
  };
  if (editing.kind === "new-section")
    return (
      <ActionDialog
        open
        onOpenChange={onOpenChange}
        title="Nova seção"
        description="Matilhas, patrulhas e equipes entram depois, pelo menu da seção, nos ramos que se dividem."
        action={createSection}
        submitLabel="Cadastrar seção"
        submitDisabled={!branch}
        hidden={{ branch }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="section-branch">Ramo</Label>
          <OptionSelect id="section-branch" value={branch} onValueChange={setBranch} options={branchOptions} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="section-name">Nome</Label>
          <Input
            id="section-name"
            name="name"
            maxLength={60}
            required
            minLength={2}
            placeholder="Ex.: Alcateia Seeonee"
          />
        </div>
      </ActionDialog>
    );
  if (editing.kind === "new-patrol")
    return (
      <ActionDialog
        open
        onOpenChange={onOpenChange}
        title={`Nova equipe em ${editing.section.name}`}
        action={createPatrol}
        submitLabel="Cadastrar equipe"
        hidden={{ sectionId: editing.section.id }}
      >
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="patrol-name">Nome</Label>
          <Input id="patrol-name" name="name" maxLength={60} required minLength={2} placeholder="Ex.: Patrulha Lobo" />
        </div>
      </ActionDialog>
    );
  const isPatrol = editing.kind === "patrol";
  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={`Renomear ${editing.item.name}`}
      description={isPatrol ? `Equipe de ${editing.sectionName}.` : undefined}
      action={updateSectionOrPatrol}
      submitLabel={isPatrol ? "Salvar equipe" : "Salvar seção"}
      hidden={{ kind: editing.kind, id: editing.item.id }}
    >
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor="section-rename">Nome</Label>
        <Input id="section-rename" name="name" defaultValue={editing.item.name} maxLength={60} required minLength={2} />
      </div>
    </ActionDialog>
  );
}

/**
 * Excluir seção (049): sem vínculos, só confirma; com vínculos, escolhe a seção do mesmo ramo que recebe tudo e vê
 * o que vai junto (e quantas marcas das Ações se perdem por já existirem no destino).
 */
function DeleteSectionDialog({
  section,
  preview,
  targets,
  onClose,
}: {
  section: SectionItem;
  preview: SectionDeletePreview;
  targets: SectionItem[];
  onClose: () => void;
}) {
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
    <ActionDialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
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
  );
}
