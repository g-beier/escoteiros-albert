"use client";

import { EmptyState } from "@geas/ui/components/empty-state";
import { useState } from "react";
import { IconPencil, IconPlus } from "@tabler/icons-react";
import { ConditionPill } from "@/components/inventory/condition-pill";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import type { Option } from "@geas/ui/components/option-controls";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { Textarea } from "@geas/ui/components/textarea";
import { cn } from "@geas/ui/lib/utils";
import {
  addUnit,
  setUnitCondition,
  transferUnit,
  updateUnit,
  writeOffUnit,
} from "@/app/(inventario)/inventario/materiais/actions";
import {
  CONDITION_LABELS,
  ORIGIN_LABELS,
  WRITE_OFF_LABELS,
  dateBR,
  timestampBR,
  writeOffOptions,
} from "@/lib/inventory/vocabulary";
import { formatCents } from "@/lib/format";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { ConditionField, EntryFields, Field, LocationField, NotesField, SelectField } from "./fields";

import type { UnitRow } from "@/lib/inventory/model";

export type { UnitRow };

type Mode = "transfer" | "condition" | "writeOff" | "edit";

/** Etiqueta (GEAS-000-0000) e descrição: campos comuns a "Adicionar peça" e "Editar/etiquetar". */
function IdentityFields({
  prefix,
  unit,
  nextTag,
  familyCode,
}: {
  prefix: string;
  unit?: UnitRow;
  nextTag: string | null;
  familyCode: string | null;
}) {
  return (
    <>
      <Field id={`${prefix}-tag`} label="Etiqueta">
        <Input
          id={`${prefix}-tag`}
          name="tag"
          defaultValue={unit?.tag ?? ""}
          placeholder={nextTag ?? (familyCode ? `GEAS-${familyCode}-0001` : "GEAS-000-0000")}
          pattern="[Gg][Ee][Aa][Ss]-\d{3}-\d{4}"
          className="num uppercase"
        />
        <span className="text-xs text-muted-foreground">
          {familyCode ? (
            <>
              Opcional até a etiqueta física ser colocada.
              {nextTag && (
                <>
                  {" "}
                  Próxima livre: <span className="num">{nextTag}</span>.
                </>
              )}
            </>
          ) : (
            "Defina o código da família do material para etiquetar."
          )}
        </span>
      </Field>
      <Field id={`${prefix}-legacy`} label="Código antigo">
        <Input
          id={`${prefix}-legacy`}
          name="legacyCode"
          maxLength={30}
          defaultValue={unit?.legacy_code ?? ""}
          placeholder="Ex.: B3"
        />
      </Field>
      <Field id={`${prefix}-description`} label="Descrição da peça" className="sm:col-span-2">
        <Textarea
          id={`${prefix}-description`}
          name="description"
          maxLength={500}
          rows={2}
          defaultValue={unit?.description ?? ""}
          placeholder="Ex.: azul e laranja, 6 espeques"
        />
      </Field>
    </>
  );
}

export function AddUnitButton({
  materialId,
  locations,
  nextTag,
  familyCode,
  locationId,
}: {
  materialId: string;
  locations: Option[];
  nextTag: string | null;
  familyCode: string | null;
  locationId?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <IconPlus data-icon="inline-start" /> Adicionar peça
      </Button>
      {open && (
        <ActionDialog
          open
          onOpenChange={setOpen}
          title="Adicionar peça"
          description="Entrada de uma peça deste material."
          action={addUnit}
          submitLabel="Adicionar"
          hidden={{ materialId }}
        >
          <LocationField id="unit-new-location" locations={locations} defaultValue={locationId} />
          <IdentityFields prefix="unit-new" nextTag={nextTag} familyCode={familyCode} />
          <ConditionField id="unit-new-condition" defaultValue="bom" />
          <EntryFields prefix="unit-new" valueLabel="Valor estimado" />
        </ActionDialog>
      )}
    </>
  );
}

export function UnitsTable({
  materialId,
  units,
  locations,
  canEdit,
  nextTag,
  familyCode,
  showLocation = true,
}: {
  materialId: string;
  units: UnitRow[];
  locations: Option[];
  canEdit: boolean;
  nextTag: string | null;
  familyCode: string | null;
  /** Sem a coluna Divisão quando a lista já é de uma divisão só (ficha filtrada). */
  showLocation?: boolean;
}) {
  const [active, setActive] = useState<{ mode: Mode; unit: UnitRow } | null>(null);
  const close = (open: boolean) => {
    if (!open) setActive(null);
  };
  const unit = active?.unit;
  /** Ações da unidade: no ⋯ e no clique direito da linha. */
  const unitActions = (row: UnitRow): RowActionGroups =>
    canEdit
      ? [
          [
            { label: "Transferir", onSelect: () => setActive({ mode: "transfer", unit: row }) },
            { label: "Mudar condição", onSelect: () => setActive({ mode: "condition", unit: row }) },
            {
              label: row.tag ? "Editar dados" : "Editar e etiquetar",
              onSelect: () => setActive({ mode: "edit", unit: row }),
            },
          ],
          [{ label: "Dar baixa", destructive: true, onSelect: () => setActive({ mode: "writeOff", unit: row }) }],
        ]
      : [];
  const hidden: Record<string, string> = unit ? { materialId, unitId: unit.id } : {};
  const current = units.filter((row) => !row.written_off_at);
  const writtenOff = units.filter((row) => row.written_off_at);
  const label = (row: UnitRow) => row.tag ?? row.legacy_code ?? "peça sem etiqueta";
  /** Descrição, notas, origem e data numa linha; a data não se separa da palavra anterior (espaço inquebrável). */
  const descriptionOf = (row: UnitRow) =>
    [
      row.description,
      row.notes,
      row.origin !== "nao_informada" && ORIGIN_LABELS[row.origin],
      row.acquired_on && dateBR(row.acquired_on),
    ]
      .filter(Boolean)
      .join(" · ")
      .replace(/ (\d{2}\/\d{2}\/\d{4})/g, "\u00a0$1");
  // Colunas vazias em todas as peças saem: a descrição, que é como se reconhece a peça, ganha o espaço.
  const show = {
    legacy: current.some((row) => row.legacy_code),
    condition: current.some((row) => row.condition),
    value: current.some((row) => row.unit_value_cents != null),
  };

  return (
    <>
      {current.length === 0 ? (
        <EmptyState title="Nenhuma peça cadastrada." />
      ) : (
        <>
          {/* Celular: lista empilhada (etiqueta, condição, descrição); a tabela só a partir de `sm`. */}
          <ul className="m-0 list-none divide-y p-0 sm:hidden" aria-label="Peças do material">
            {current.map((row) => (
              <li key={row.id} className="flex items-start gap-3 px-4 py-3">
                <div className="grid min-w-0 flex-1 gap-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="num text-sm font-semibold">
                      {row.tag ?? <span className="font-normal text-muted-foreground">sem etiqueta</span>}
                    </span>
                    {row.legacy_code && <span className="num text-xs text-muted-foreground">{row.legacy_code}</span>}
                    {row.condition && <ConditionPill condition={row.condition} />}
                  </div>
                  {(descriptionOf(row) || showLocation) && (
                    <p className="m-0 text-xs [text-wrap:pretty] text-muted-foreground">
                      {[showLocation && row.path, descriptionOf(row)].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
                {canEdit && <RowActionsButton groups={unitActions(row)} label={`Ações da ${label(row)}`} />}
              </li>
            ))}
          </ul>
          <Table containerClassName="max-sm:hidden sm:overflow-visible">
            <TableCaption className="sr-only">Peças do material</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className={cn("w-36")}>Etiqueta</TableHead>
                {show.legacy && <TableHead className={cn("w-24")}>Cód. antigo</TableHead>}
                {showLocation && <TableHead className={cn("min-w-44")}>Divisão</TableHead>}
                {show.condition && <TableHead className={cn("w-32")}>Condição</TableHead>}
                {show.value && <TableHead className={cn("w-28 text-right")}>Valor</TableHead>}
                <TableHead>Descrição</TableHead>
                {canEdit && (
                  <TableHead className={cn("w-20")}>
                    <span className="sr-only">Ações</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {current.map((row) => (
                <RowContextMenu key={row.id} groups={unitActions(row)} render={<TableRow />}>
                  <TableCell className={cn("num font-semibold")}>
                    {row.tag ?? <span className="font-normal text-muted-foreground">sem etiqueta</span>}
                  </TableCell>
                  {show.legacy && (
                    <TableCell className={cn("num")}>
                      {row.legacy_code ?? <span className="text-muted-foreground">—</span>}
                    </TableCell>
                  )}
                  {showLocation && <TableCell className={cn("whitespace-normal")}>{row.path}</TableCell>}
                  {show.condition && (
                    <TableCell>
                      <ConditionPill condition={row.condition} />
                    </TableCell>
                  )}
                  {show.value && (
                    <TableCell className={cn("text-right num")}>
                      {row.unit_value_cents != null ? (
                        formatCents(row.unit_value_cents)
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell className={cn("[text-wrap:pretty] whitespace-normal text-muted-foreground")}>
                    {descriptionOf(row) || "—"}
                  </TableCell>
                  {canEdit && (
                    <TableCell>
                      <span className="flex items-center justify-end gap-1">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Editar peça"
                          onClick={() => setActive({ mode: "edit", unit: row })}
                          aria-label={`Editar peça: ${label(row)}`}
                        >
                          <IconPencil aria-hidden />
                        </Button>
                        <RowActionsButton groups={unitActions(row)} label={`Ações da ${label(row)}`} />
                      </span>
                    </TableCell>
                  )}
                </RowContextMenu>
              ))}
            </TableBody>
          </Table>
        </>
      )}

      {writtenOff.length > 0 && (
        <details className="border-t px-4 py-2.5 text-xs">
          <summary className="cursor-pointer font-semibold text-muted-foreground">
            Peças baixadas ({writtenOff.length})
          </summary>
          <ul className="m-0 mt-2 grid list-none gap-1 p-0">
            {writtenOff.map((row) => (
              <li key={row.id} className="flex flex-wrap gap-x-2 text-muted-foreground">
                <span className="num font-semibold text-foreground">{label(row)}</span>
                <span>
                  {row.write_off_reason && WRITE_OFF_LABELS[row.write_off_reason]} em{" "}
                  <span className="num">{timestampBR(row.written_off_at!)}</span>
                </span>
                {row.description && <span className="whitespace-pre-line">· {row.description}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {unit && active.mode === "transfer" && (
        <ActionDialog
          open
          onOpenChange={close}
          title={`Transferir ${label(unit)}`}
          action={transferUnit}
          submitLabel="Transferir"
          hidden={hidden}
          description={`Hoje em ${unit.path}.`}
        >
          <LocationField
            id="unit-transfer-location"
            label="Para a divisão"
            locations={locations.filter((option) => option.value !== unit.location_id)}
          />
          <NotesField id="unit-transfer-notes" />
        </ActionDialog>
      )}

      {unit && active.mode === "condition" && (
        <ActionDialog
          open
          onOpenChange={close}
          title={`Condição de ${label(unit)}`}
          action={setUnitCondition}
          submitLabel="Registrar"
          hidden={hidden}
          description={unit.condition ? `Hoje: ${CONDITION_LABELS[unit.condition].toLowerCase()}.` : undefined}
        >
          <ConditionField id="unit-condition" label="Nova condição" />
          <NotesField id="unit-condition-notes" />
        </ActionDialog>
      )}

      {unit && active.mode === "writeOff" && (
        <ActionDialog
          open
          onOpenChange={close}
          title={`Dar baixa em ${label(unit)}`}
          action={writeOffUnit}
          submitLabel="Dar baixa"
          destructive
          hidden={hidden}
          description="Saída definitiva do patrimônio. A peça continua no histórico."
        >
          <SelectField id="unit-writeoff-reason" name="reason" label="Motivo" options={writeOffOptions} />
          <NotesField id="unit-writeoff-notes" />
        </ActionDialog>
      )}

      {unit && active.mode === "edit" && (
        <ActionDialog
          open
          onOpenChange={close}
          title={unit.tag ? `Editar ${unit.tag}` : "Editar e etiquetar peça"}
          action={updateUnit}
          submitLabel="Salvar"
          hidden={hidden}
          description={`Em ${unit.path}. Divisão e condição mudam pelas ações próprias, que ficam no histórico.`}
        >
          <IdentityFields prefix="unit-edit" unit={unit} nextTag={nextTag} familyCode={familyCode} />
          <EntryFields prefix="unit-edit" defaults={unit} valueLabel="Valor estimado" />
        </ActionDialog>
      )}
    </>
  );
}
