"use client";

import { Fragment, useActionState, useOptimistic, useState, useTransition } from "react";
import { IconPlus } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { Input } from "@geas/ui/components/input";
import { Label, RequiredNote } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import {
  announce,
  DragHandle,
  DragHandleSpacer,
  DROP_CLASS,
  useTreeDrag,
  type DropPlace,
  type HandleProps,
  type MoveKey,
} from "@geas/ui/components/tree-drag";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import {
  deleteControlItem,
  placeControlItem,
  saveControlItem,
  toggleControlItem,
} from "@/app/(associados)/associados/configuracoes/itens/actions";
import { RowContextMenu } from "@/components/shell/row-actions";
import { ActiveBadge, catalogActionGroups, CatalogRowActions, useCatalogCommand } from "@/components/shell/catalog-row";
import {
  audienceNames,
  audiencesSummary,
  CONTROL_AUDIENCES,
  CONTROL_ITEM_KINDS,
  CONTROL_STATUSES,
  CONTROL_VALUE_KINDS,
  controlValueKind,
  directorateLabels,
  DIRECTORATES,
  itemKindLabels,
  orderedItems,
  statusLabels,
  validityLabel,
  valueKindLabels,
  type ControlAudience,
  type ControlItem,
  type Directorate,
} from "@/lib/associates/controls";
import { Field } from "./associate-form";
import { ActionForm } from "@geas/ui/components/action-form";

const kindOptions = CONTROL_ITEM_KINDS.map((value) => ({ value, label: itemKindLabels[value] }));
const directorateOptions = DIRECTORATES.map((value) => ({ value, label: directorateLabels[value] }));
const initialOptions = CONTROL_STATUSES.map((value) => ({ value, label: statusLabels[value] }));
const valueKindOptions = CONTROL_VALUE_KINDS.map((value) => ({ value, label: valueKindLabels[value] }));

/** Para onde vai um item: diretoria e índice (0..n) entre os outros itens dela. */
type Destination = { directorate: Directorate; index: number };

/** Chave da linha de cabeçalho de uma diretoria: soltar nela põe o item no começo (serve para diretoria vazia). */
const headerKey = (directorate: Directorate) => `d:${directorate}`;
const headerOf = (key: string) => (key.startsWith("d:") ? (key.slice(2) as Directorate) : null);

const othersIn = (items: ControlItem[], directorate: Directorate, id: string) =>
  orderedItems(items.filter((i) => i.directorate === directorate && i.id !== id));

/** Destino de soltar `id` antes/depois de um item ou no cabeçalho de uma diretoria. */
function dropDestination(items: ControlItem[], id: string, target: string, place: DropPlace): Destination | null {
  const header = headerOf(target);
  if (header) return { directorate: header, index: 0 };
  const item = items.find((i) => i.id === target);
  if (!item) return null;
  const at = othersIn(items, item.directorate, id).findIndex((i) => i.id === target);
  return { directorate: item.directorate, index: at + (place === "after" ? 1 : 0) };
}

/** Destino das setas: troca com o vizinho e, na ponta, passa para o fim da diretoria de cima ou o começo da de baixo. */
function keyDestination(items: ControlItem[], id: string, move: MoveKey): Destination | null {
  const item = items.find((i) => i.id === id);
  if (!item || (move !== "up" && move !== "down")) return null;
  const index = orderedItems(items.filter((i) => i.directorate === item.directorate)).findIndex((i) => i.id === id);
  const others = othersIn(items, item.directorate, id);
  const d = DIRECTORATES.indexOf(item.directorate);
  if (move === "up") {
    if (index > 0) return { directorate: item.directorate, index: index - 1 };
    const above = DIRECTORATES[d - 1];
    return above ? { directorate: above, index: othersIn(items, above, id).length } : null;
  }
  if (index < others.length) return { directorate: item.directorate, index: index + 1 };
  const below = DIRECTORATES[d + 1];
  return below ? { directorate: below, index: 0 } : null;
}

/** Itens depois de mover `id` para o destino; as duas diretorias ficam com posições 1..n, como no banco. */
function placeLocal(items: ControlItem[], id: string, to: Destination): ControlItem[] {
  const moving = items.find((i) => i.id === id);
  if (!moving) return items;
  const list = othersIn(items, to.directorate, id);
  list.splice(to.index, 0, { ...moving, directorate: to.directorate });
  const placed = new Map(list.map((item, index) => [item.id, { ...item, position: index + 1 }]));
  if (moving.directorate !== to.directorate)
    othersIn(items, moving.directorate, id).forEach((item, index) =>
      placed.set(item.id, { ...item, position: index + 1 }),
    );
  return items.map((item) => placed.get(item.id) ?? item);
}

/**
 * Itens de controle por diretoria. Quem edita cria, edita (diálogo), inativa/reativa, exclui (com as situações
 * registradas no item, depois de confirmar) e reordena arrastando pela alça, também para outra diretoria (soltar no
 * cabeçalho põe no começo dela; cada soltura grava na hora, control_item_place).
 */
export function ControlItemsManager({
  items: saved,
  statusCounts,
  canEdit,
}: {
  items: ControlItem[];
  /** Situações registradas por item. */
  statusCounts: Record<string, number>;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<{ item: ControlItem | null; directorate: Directorate } | null>(null);
  const [items, applyPlace] = useOptimistic(saved, (current, move: { id: string; to: Destination }) =>
    placeLocal(current, move.id, move.to),
  );
  const [placing, startPlacing] = useTransition();
  const byId = new Map(items.map((i) => [i.id, i]));
  const move = (id: string, to: Destination | null) => {
    if (!to) return;
    startPlacing(async () => {
      applyPlace({ id, to });
      const result = await placeControlItem(id, to.index + 1, to.directorate);
      if (result.error) toast.error(result.error);
    });
  };
  const drag = useTreeDrag({
    order: DIRECTORATES.flatMap((directorate) =>
      orderedItems(items.filter((i) => i.directorate === directorate)).map((i) => i.id),
    ),
    flat: true,
    labelOf: (id) => byId.get(id)?.name ?? "",
    dropError: (id, target) => (id === target ? "" : null),
    onDrop: (id, target, place) => move(id, dropDestination(items, id, target, place)),
  });
  /** Setas na alça: sobe/desce e, na ponta, passa para a diretoria vizinha. */
  const keyMove = (id: string) => (key: MoveKey) => {
    const to = keyDestination(items, id, key);
    if (!to) return announce("Não dá para mover para lá.");
    move(id, to);
    announce(`${byId.get(id)?.name}: ${directorateLabels[to.directorate]}, posição ${to.index + 1}.`);
  };
  const active = items.filter((i) => i.active).length;
  const columns = canEdit ? 7 : 6;

  return (
    <SectionCard aria-labelledby="items-title" className="min-w-0">
      <SectionHeader title="Itens de controle" titleId="items-title">
        <SectionCount>
          {active} ativos de {items.length}
        </SectionCount>
        {canEdit && (
          <Button onClick={() => setEditing({ item: null, directorate: "administrativa" })}>
            <IconPlus data-icon="inline-start" /> Novo item
          </Button>
        )}
      </SectionHeader>
      <div className="overflow-x-auto">
        <Table className="min-w-[760px]">
          <TableCaption className="sr-only">Itens de controle por diretoria</TableCaption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Item</TableHead>
              <TableHead className="w-24">Tipo</TableHead>
              <TableHead className="w-60">Se aplica a (valor inicial)</TableHead>
              <TableHead className="w-24">Validade</TableHead>
              <TableHead className="w-28">No desligamento</TableHead>
              <TableHead className="w-24">Status</TableHead>
              {canEdit && (
                <TableHead className="w-20">
                  <span className="sr-only">Ações</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {DIRECTORATES.map((directorate) => {
              const group = orderedItems(items.filter((i) => i.directorate === directorate));
              return (
                <Fragment key={directorate}>
                  <TableRow
                    className={cn("hover:bg-transparent", drag.dropFor(headerKey(directorate)) && DROP_CLASS.inside)}
                    {...(canEdit ? drag.rowProps(headerKey(directorate)) : {})}
                  >
                    <TableHead
                      scope="colgroup"
                      colSpan={columns}
                      className="h-7 bg-muted/50 px-3 text-xs font-semibold"
                    >
                      {directorateLabels[directorate]}{" "}
                      <span className="num font-normal text-muted-foreground">({group.length})</span>
                    </TableHead>
                  </TableRow>
                  {group.length === 0 && (
                    <TableRow
                      className={cn("hover:bg-transparent", drag.dropFor(headerKey(directorate)) && DROP_CLASS.inside)}
                      {...(canEdit ? drag.rowProps(headerKey(directorate)) : {})}
                    >
                      <TableCell colSpan={columns} className="text-xs text-muted-foreground">
                        Nenhum item.
                      </TableCell>
                    </TableRow>
                  )}
                  {group.map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      statuses={statusCounts[item.id] ?? 0}
                      canEdit={canEdit}
                      draggable={canEdit && items.length > 1}
                      placing={placing}
                      dragging={drag.dragKey === item.id}
                      drop={drag.dropFor(item.id)}
                      rowProps={drag.rowProps(item.id)}
                      handleProps={{ ...drag.handleProps(item.id), onKeyMove: keyMove(item.id) }}
                      onEdit={() => setEditing({ item, directorate: item.directorate })}
                    />
                  ))}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {drag.dragKey && (
        <p className="m-0 border-t px-4 py-2 text-xs" aria-live="polite">
          {drag.hint ? (
            <span className="text-destructive">{drag.hint}</span>
          ) : (
            <span className="text-muted-foreground">
              Solte acima ou abaixo de outro item, ou no nome de uma diretoria para pôr no começo dela.
            </span>
          )}
        </p>
      )}
      {canEdit && (
        <Dialog
          open={editing !== null}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        >
          <DialogContent className="w-[min(36rem,calc(100%-2rem))]">
            {editing && (
              <ItemForm
                key={editing.item?.id ?? "new"}
                item={editing.item}
                directorate={editing.directorate}
                onDone={() => setEditing(null)}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </SectionCard>
  );
}

type RowProps = {
  item: ControlItem;
  statuses: number;
  canEdit: boolean;
  draggable: boolean;
  placing: boolean;
  dragging: boolean;
  drop: DropPlace | null;
  rowProps: ReturnType<ReturnType<typeof useTreeDrag>["rowProps"]>;
  handleProps: HandleProps;
  onEdit: () => void;
};

function ItemRow({
  item,
  statuses,
  canEdit,
  draggable,
  placing,
  dragging,
  drop,
  rowProps,
  handleProps,
  onEdit,
}: RowProps) {
  const [run, pending] = useCatalogCommand();
  const valueKind = controlValueKind(item.value_kind);
  const groups = canEdit
    ? catalogActionGroups({
        onEdit,
        active: item.active,
        busy: pending,
        onToggle: () => run(() => toggleControlItem(item.id, !item.active)),
        onDelete: () =>
          run(() => deleteControlItem(item.id), {
            title: `Excluir o item “${item.name}”?`,
            description:
              statuses > 0
                ? `Saem com ele ${statuses} ${statuses === 1 ? "situação registrada" : "situações registradas"} (de associados e responsáveis), e a coluna some da matriz. Não dá para desfazer; para só tirar das telas, inative.`
                : "Nenhuma situação registrada nele. A coluna some da matriz.",
            confirmLabel: "Excluir item",
          }),
      })
    : [];
  return (
    <RowContextMenu
      groups={groups}
      render={
        <TableRow
          className={cn(!item.active && "text-muted-foreground", dragging && "opacity-40", drop && DROP_CLASS[drop])}
          {...(canEdit ? rowProps : {})}
        />
      }
    >
      <TableCell className="whitespace-normal">
        <div className="flex items-center gap-2">
          {canEdit &&
            (draggable ? <DragHandle id={item.id} disabled={placing} {...handleProps} /> : <DragHandleSpacer />)}
          <span className="font-medium" data-copy>
            {item.name}
          </span>
        </div>
      </TableCell>
      <TableCell>
        {itemKindLabels[item.kind]}
        {valueKind !== "situacao" && (
          <span className="block text-xs text-muted-foreground">mostra {valueKindLabels[valueKind].toLowerCase()}</span>
        )}
      </TableCell>
      <TableCell className="whitespace-normal">{audiencesSummary(item.audiences)}</TableCell>
      <TableCell>{validityLabel(item.validity_months)}</TableCell>
      <TableCell>{item.remove_on_leave ? "Remover" : "—"}</TableCell>
      <TableCell>
        <ActiveBadge active={item.active} feminine={false} />
      </TableCell>
      {canEdit && (
        <TableCell>
          <CatalogRowActions name={item.name} groups={groups} onEdit={onEdit} />
        </TableCell>
      )}
    </RowContextMenu>
  );
}

function ItemForm({
  item,
  directorate: initialDirectorate,
  onDone,
}: {
  item: ControlItem | null;
  directorate: Directorate;
  onDone: () => void;
}) {
  const [kind, setKind] = useState<string>(item?.kind ?? "documento");
  const [valueKind, setValueKind] = useState<string>(item?.value_kind ?? "situacao");
  const [directorate, setDirectorate] = useState<string>(item?.directorate ?? initialDirectorate);
  // público → valor inicial ("" = sem registro); ausente = não se aplica
  const [audiences, setAudiences] = useState<Partial<Record<ControlAudience, string>>>(
    Object.fromEntries((item?.audiences ?? []).map((a) => [a.audience, a.initial_status ?? ""])),
  );
  const [removeOnLeave, setRemoveOnLeave] = useState(item?.remove_on_leave ?? false);
  const [state, action, pending] = useActionState(async (previous: ActionResult, data: FormData) => {
    const result = await saveControlItem(previous, data);
    if (result.error && !result.field) toast.error(result.error);
    else if (result.success) {
      toast.success(result.success);
      onDone();
    }
    return result;
  }, {});
  const removed = (item?.audiences ?? []).map((a) => a.audience).filter((a) => audiences[a] === undefined);
  const toggleAudience = (audience: ControlAudience, checked: boolean) =>
    setAudiences((current) => {
      const next = { ...current };
      if (checked) next[audience] = "pendente";
      else delete next[audience];
      return next;
    });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{item ? `Editar ${item.name}` : "Novo item de controle"}</DialogTitle>
        <DialogDescription>
          Validade em branco: não vence. Ao desligar alguém, os itens marcados para remover ficam “a remover”.
        </DialogDescription>
      </DialogHeader>
      <ActionForm action={action} result={state} className="grid gap-3">
        <RequiredNote />
        {item && (
          <>
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="active" value={String(item.active)} />
          </>
        )}
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="valueKind" value={valueKind} />
        <input type="hidden" name="directorate" value={directorate} />
        {CONTROL_AUDIENCES.filter((a) => audiences[a] !== undefined).map((a) => (
          <Fragment key={a}>
            <input type="hidden" name={`applies-${a}`} value="on" />
            <input type="hidden" name={`initial-${a}`} value={audiences[a]} />
          </Fragment>
        ))}
        {removeOnLeave && <input type="hidden" name="removeOnLeave" value="on" />}
        <div className="grid items-start gap-3 sm:grid-cols-2">
          <Field id="item-name" label="Nome" required className="sm:col-span-2">
            <Input
              id="item-name"
              name="name"
              required
              minLength={2}
              maxLength={80}
              defaultValue={item?.name ?? ""}
              placeholder="Ex.: Ficha médica"
            />
          </Field>
          <Field id="item-directorate" label="Diretoria">
            <OptionSelect
              id="item-directorate"
              value={directorate}
              onValueChange={setDirectorate}
              options={directorateOptions}
            />
          </Field>
          <Field id="item-kind" label="Tipo">
            <OptionSelect id="item-kind" value={kind} onValueChange={setKind} options={kindOptions} />
          </Field>
          <fieldset className="m-0 grid gap-1.5 border-0 p-0 sm:col-span-2" data-field="applies">
            <legend className="mb-1.5 text-sm font-medium">Se aplica a</legend>
            <p className="m-0 text-xs text-muted-foreground">
              O valor inicial fica preenchido quando a pessoa é cadastrada. Mudar o valor inicial não altera as
              situações já gravadas; marcar um público preenche o valor inicial de quem já está ativo nele.
            </p>
            <div className="grid grid-cols-[minmax(8rem,auto)_1fr] items-center gap-x-4 gap-y-2">
              <span className="text-xs font-medium text-muted-foreground">Público</span>
              <span className="text-xs font-medium text-muted-foreground">Valor inicial</span>
              {CONTROL_AUDIENCES.map((a) => {
                const applies = audiences[a] !== undefined;
                return (
                  <Fragment key={a}>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id={`item-audience-${a}`}
                        checked={applies}
                        onCheckedChange={(checked) => toggleAudience(a, checked === true)}
                      />
                      <Label htmlFor={`item-audience-${a}`}>{audienceNames[a]}</Label>
                    </div>
                    <div>
                      <Label htmlFor={`item-initial-${a}`} className="sr-only">
                        Valor inicial: {audienceNames[a]}
                      </Label>
                      <OptionSelect
                        id={`item-initial-${a}`}
                        value={audiences[a] ?? ""}
                        disabled={!applies}
                        emptyLabel="Sem registro"
                        options={initialOptions}
                        onValueChange={(value) => setAudiences((current) => ({ ...current, [a]: value }))}
                        className="sm:max-w-56"
                      />
                    </div>
                  </Fragment>
                );
              })}
            </div>
            {removed.length > 0 && (
              <p role="status" className="m-0 text-xs text-destructive">
                Ao salvar, as situações de {removed.map((a) => audienceNames[a]).join(" e ")} neste item serão excluídas
                (menos as “a remover”).
              </p>
            )}
          </fieldset>
          <Field id="item-validity" label="Validade (meses)" hint="Em branco: não vence. Ficha médica: 12.">
            <Input
              id="item-validity"
              name="validityMonths"
              type="number"
              min={1}
              max={120}
              step={1}
              className="num"
              defaultValue={item?.validity_months ?? ""}
            />
          </Field>
          <Field
            id="item-value-kind"
            label="Mostra na célula"
            hint="Ano ou Data: a matriz mostra o valor (ex.: 2026, 31/03/27) na cor da situação."
          >
            <OptionSelect
              id="item-value-kind"
              value={valueKind}
              onValueChange={setValueKind}
              options={valueKindOptions}
            />
          </Field>
          <div className="flex items-center gap-2 sm:col-span-2">
            <Checkbox
              id="item-remove"
              checked={removeOnLeave}
              onCheckedChange={(checked) => setRemoveOnLeave(checked === true)}
            />
            <Label htmlFor="item-remove">Remover no desligamento (canais e acessos)</Label>
          </div>
          {removeOnLeave && (
            <>
              <Field
                id="item-removal-hint"
                label="Como remover"
                hint="Aparece no assistente de desligamento, ao lado do item."
              >
                <Input
                  id="item-removal-hint"
                  name="removalHint"
                  maxLength={200}
                  defaultValue={item?.removal_hint ?? ""}
                  placeholder="Ex.: tirar do grupo pelo celular da secretaria"
                />
              </Field>
              <Field id="item-removal-url" label="Link" hint="O grupo, o painel do sistema…">
                <Input
                  id="item-removal-url"
                  name="removalUrl"
                  type="url"
                  maxLength={500}
                  defaultValue={item?.removal_url ?? ""}
                  placeholder="https://"
                />
              </Field>
            </>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDone}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Salvando…" : item ? "Salvar item" : "Criar item"}
          </Button>
        </DialogFooter>
      </ActionForm>
    </>
  );
}
