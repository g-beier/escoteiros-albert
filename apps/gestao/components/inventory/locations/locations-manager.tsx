"use client";

import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { useActionState, useEffect, useOptimistic, useState, useTransition } from "react";
import { IconPlus } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { DragHandle, DROP_CLASS, useTreeDrag, type DropPlace, type HandleProps } from "@geas/ui/components/tree-drag";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { Textarea } from "@geas/ui/components/textarea";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import {
  deleteLocation,
  placeLocation,
  saveLocation,
  toggleLocation,
} from "@/app/(inventario)/inventario/configuracoes/divisoes/actions";
import { RowContextMenu } from "@/components/shell/row-actions";
import { ActiveBadge, catalogActionGroups, CatalogRowActions, useCatalogCommand } from "@/components/shell/catalog-row";
import { placeError, placeLocal } from "@/lib/inventory/locations";
import { ColorSwatches } from "@/components/shell/color-swatches";
import { FILL_COLOR_HEX, FILL_COLOR_LABELS } from "@/lib/fill-colors";

import type { LocationItem } from "@/lib/inventory/model";
import { ActionForm } from "@geas/ui/components/action-form";

export type { LocationItem };

const initial: ActionResult = {};
type Editing = { location: LocationItem | null; parentId: string | null };

/**
 * Árvore de divisões na ordem escolhida pelo gestor; a indentação mostra o nível. O gestor arrasta pela alça
 * (acima, abaixo ou no meio de outra, para pôr dentro dela) e cada soltura grava na hora (inventory_place_location).
 */
export function LocationsManager({ locations: saved, canManage }: { locations: LocationItem[]; canManage: boolean }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [locations, applyPlace] = useOptimistic(
    saved,
    (items, move: { id: string; target: string; place: DropPlace }) =>
      placeLocal(items, move.id, move.target, move.place),
  );
  const [placing, startPlacing] = useTransition();
  const byId = new Map(locations.map((location) => [location.id, location]));
  const drag = useTreeDrag({
    order: locations.map((location) => location.id),
    parentOf: (id) => byId.get(id)?.parentId ?? null,
    labelOf: (id) => byId.get(id)?.name ?? "",
    dropError: (id, target, place) => placeError(locations, id, target, place),
    onDrop: (id, target, place) =>
      startPlacing(async () => {
        applyPlace({ id, target, place });
        const result = await placeLocation(id, target, place);
        if (result.error) toast.error(result.error);
      }),
  });
  const active = locations.filter((location) => location.active).length;
  return (
    <SectionCard aria-labelledby="locations-title">
      <SectionHeader title="Divisões" titleId="locations-title">
        <SectionCount>
          {active} ativas de {locations.length}
        </SectionCount>
        {canManage && (
          <Button onClick={() => setEditing({ location: null, parentId: null })}>
            <IconPlus data-icon="inline-start" /> Nova divisão
          </Button>
        )}
      </SectionHeader>
      {locations.length === 0 ? (
        <EmptyState title="Nenhuma divisão cadastrada ainda." />
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[640px]">
            <TableCaption className="sr-only">Divisões do inventário</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Divisão</TableHead>
                <TableHead className="w-28 text-right" title="Lotes com saldo e peças nesta divisão">
                  Aqui
                </TableHead>
                <TableHead className="w-36 text-right" title="Somando as subdivisões">
                  Com subdivisões
                </TableHead>
                <TableHead className="w-24">Status</TableHead>
                {canManage && (
                  <TableHead className="w-20">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {locations.map((location) => (
                <LocationRow
                  key={location.id}
                  location={location}
                  canManage={canManage}
                  hasChildren={locations.some((child) => child.parentId === location.id)}
                  placing={placing}
                  dragging={drag.dragKey === location.id}
                  drop={drag.dropFor(location.id)}
                  rowProps={drag.rowProps(location.id)}
                  handleProps={drag.handleProps(location.id)}
                  onEdit={() => setEditing({ location, parentId: location.parentId })}
                  onAddChild={() => setEditing({ location: null, parentId: location.id })}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {drag.dragKey && (
        <p className="m-0 border-t px-4 py-2 text-xs" aria-live="polite">
          {drag.hint ? (
            <span className="text-destructive">{drag.hint}</span>
          ) : (
            <span className="text-muted-foreground">
              Solte acima, abaixo ou no meio de uma divisão (para pôr dentro dela).
            </span>
          )}
        </p>
      )}
      {canManage && (
        <Dialog
          open={editing !== null}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        >
          <DialogContent className="w-[min(34rem,calc(100%-2rem))]">
            {editing !== null && (
              <LocationForm
                key={editing.location?.id ?? `new-${editing.parentId ?? "root"}`}
                editing={editing}
                locations={locations}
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
  location: LocationItem;
  canManage: boolean;
  hasChildren: boolean;
  placing: boolean;
  dragging: boolean;
  drop: DropPlace | null;
  rowProps: ReturnType<ReturnType<typeof useTreeDrag>["rowProps"]>;
  handleProps: HandleProps;
  onEdit: () => void;
  onAddChild: () => void;
};

function LocationRow({
  location,
  canManage,
  hasChildren,
  placing,
  dragging,
  drop,
  rowProps,
  handleProps,
  onEdit,
  onAddChild,
}: RowProps) {
  const [run, pending] = useCatalogCommand();
  const groups = canManage
    ? catalogActionGroups({
        onEdit,
        extra: [location.active && { label: "Nova subdivisão…", onSelect: onAddChild }],
        active: location.active,
        busy: pending,
        onToggle: () => run(() => toggleLocation(location.id, !location.active)),
        deleteBlocked: hasChildren
          ? "Tem subdivisões"
          : location.history
            ? "Já guardou material (tem histórico)"
            : null,
        onDelete: () =>
          run(() => deleteLocation(location.id), {
            title: `Excluir a divisão “${location.path}”?`,
            description: "Ela nunca guardou material e sai da árvore.",
            confirmLabel: "Excluir divisão",
          }),
      })
    : [];
  return (
    <RowContextMenu
      groups={groups}
      render={
        <TableRow
          className={cn(
            !location.active && "text-muted-foreground",
            dragging && "opacity-40",
            drop && DROP_CLASS[drop],
          )}
          {...rowProps}
        />
      }
    >
      <TableCell>
        <div className="flex items-center gap-1.5">
          {canManage && <DragHandle id={location.id} disabled={placing} {...handleProps} />}
          <div
            style={{ marginLeft: `${location.depth * 1.25}rem` }}
            className={cn("min-w-0 flex-1", location.depth > 0 && "border-l border-dashed")}
          >
            <div className={cn(location.depth > 0 && "pl-2")}>
              <span className="inline-flex items-center gap-1.5">
                <ColorDot location={location} />
                <Link
                  href={`/inventario/materiais?divisao=${location.id}`}
                  className={cn("hover:underline", location.depth === 0 ? "font-semibold" : "font-medium")}
                  data-copy
                  draggable={false}
                >
                  {location.name}
                </Link>
              </span>
              {location.description && (
                <div className="text-xs whitespace-pre-line text-muted-foreground">{location.description}</div>
              )}
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell className="text-right num">
        {location.own || <span className="text-muted-foreground">—</span>}
      </TableCell>
      <TableCell className="text-right num text-muted-foreground">{location.total}</TableCell>
      <TableCell>
        <ActiveBadge active={location.active} />
      </TableCell>
      {canManage && (
        <TableCell>
          <CatalogRowActions name={location.path} groups={groups} onEdit={onEdit} />
        </TableCell>
      )}
    </RowContextMenu>
  );
}

/**
 * Cor da divisão na folha de conferência: a escolhida, cheia; a herdada da divisão de cima, só o contorno (para se ver
 * de onde vem). Sem cor nenhuma, nada.
 */
function ColorDot({ location }: { location: LocationItem }) {
  const color = location.effectiveColor;
  if (!color) return null;
  const own = location.color === color;
  return (
    <span
      className={cn("inline-block size-2.5 shrink-0 rounded-full", own ? "border border-foreground/20" : "border-2")}
      style={own ? { background: FILL_COLOR_HEX[color] } : { borderColor: FILL_COLOR_HEX[color] }}
      title={`Cor: ${FILL_COLOR_LABELS[color]}${own ? "" : " (da divisão de cima)"}`}
      role="img"
      aria-label={`Cor ${FILL_COLOR_LABELS[color]}${own ? "" : ", da divisão de cima"}`}
    />
  );
}

function LocationForm({
  editing,
  locations,
  onDone,
}: {
  editing: Editing;
  locations: LocationItem[];
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(saveLocation, initial);
  const { location } = editing;
  const [parentId, setParentId] = useState(editing.parentId ?? "");
  const [color, setColor] = useState<string>(location?.color ?? "");
  // Sem cor própria, vale a da divisão de cima escolhida no formulário (o círculo "Da divisão de cima").
  const inherited = locations.find((item) => item.id === parentId)?.effectiveColor ?? null;
  useActionToast(state);
  useEffect(() => {
    if (state.success) onDone();
  }, [state, onDone]);
  // Superior possível: divisões ativas que não sejam a própria nem estejam dentro dela.
  const parents = locations
    .filter((item) => item.active && (!location || (item.id !== location.id && !item.ancestors.includes(location.id))))
    .map((item) => ({ value: item.id, label: item.path }));
  const field = (id: string) => `location-${location?.id ?? "new"}-${id}`;
  return (
    <ActionForm action={action} result={state} className="grid gap-3">
      <DialogHeader>
        <DialogTitle>{location ? `Editar ${location.name}` : "Nova divisão"}</DialogTitle>
        <DialogDescription>
          Divisões são lugares na sede (armário, estante, prateleira, caixa de patrulha). Deixe a superior vazia para
          uma divisão de primeiro nível.
        </DialogDescription>
      </DialogHeader>
      {location && <input type="hidden" name="id" value={location.id} />}
      <input type="hidden" name="parentId" value={parentId} />
      <input type="hidden" name="color" value={color} />
      <div className="grid gap-1.5">
        <Label htmlFor={field("name")}>Nome</Label>
        <Input
          id={field("name")}
          name="name"
          defaultValue={location?.name}
          maxLength={80}
          placeholder="Ex.: Armário de ferro"
          required
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={field("parent")}>Dentro de</Label>
        <OptionSelect
          id={field("parent")}
          value={parentId}
          onValueChange={setParentId}
          options={parents}
          emptyLabel="Nenhuma (primeiro nível)"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={field("description")}>Descrição (opcional)</Label>
        <Textarea
          id={field("description")}
          name="description"
          defaultValue={location?.description ?? ""}
          maxLength={300}
          rows={2}
          placeholder="Ex.: Sala da diretoria, ao lado da porta"
        />
      </div>
      <ColorSwatches
        legend="Cor na folha de conferência"
        value={color}
        onChange={setColor}
        automatic={{
          label: inherited ? `Da divisão de cima (${FILL_COLOR_LABELS[inherited]})` : "Sem cor (cinza)",
          fill: inherited ? FILL_COLOR_HEX[inherited] : "transparent",
        }}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : location ? "Salvar divisão" : "Cadastrar divisão"}
        </Button>
      </DialogFooter>
    </ActionForm>
  );
}
