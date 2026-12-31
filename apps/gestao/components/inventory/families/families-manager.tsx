"use client";

import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { useActionState, useEffect, useState } from "react";
import { IconPlus } from "@tabler/icons-react";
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
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { deleteFamily, saveFamily, toggleFamily } from "@/app/(inventario)/inventario/configuracoes/familias/actions";
import { RowContextMenu } from "@/components/shell/row-actions";
import { ActiveBadge, catalogActionGroups, CatalogRowActions, useCatalogCommand } from "@/components/shell/catalog-row";

import type { FamilyItem } from "@/lib/inventory/model";
import { ActionForm } from "@geas/ui/components/action-form";

export type { FamilyItem };

const initial: ActionResult = {};

export function FamiliesManager({ families, canManage }: { families: FamilyItem[]; canManage: boolean }) {
  const [editing, setEditing] = useState<FamilyItem | "new" | null>(null);
  return (
    <SectionCard aria-labelledby="families-title">
      <SectionHeader title="Famílias" titleId="families-title">
        <SectionCount>
          {families.filter((f) => f.active).length} ativas de {families.length}
        </SectionCount>
        {canManage && (
          <Button onClick={() => setEditing("new")}>
            <IconPlus data-icon="inline-start" /> Nova família
          </Button>
        )}
      </SectionHeader>
      {families.length === 0 ? (
        <EmptyState art="start" title="Nenhuma família cadastrada ainda." />
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[560px]">
            <TableCaption className="sr-only">Famílias de materiais</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-24">Código</TableHead>
                <TableHead>Família</TableHead>
                <TableHead className="w-28 text-right">Materiais</TableHead>
                <TableHead className="w-28 text-right" title="Peças com etiqueta">
                  Etiquetadas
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
              {families.map((family) => (
                <FamilyRow key={family.id} family={family} canManage={canManage} onEdit={() => setEditing(family)} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {canManage && (
        <Dialog
          open={editing !== null}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        >
          <DialogContent className="w-[min(30rem,calc(100%-2rem))]">
            {editing !== null && (
              <FamilyForm
                key={editing === "new" ? "new" : editing.id}
                family={editing === "new" ? null : editing}
                onDone={() => setEditing(null)}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </SectionCard>
  );
}

function FamilyRow({ family, canManage, onEdit }: { family: FamilyItem; canManage: boolean; onEdit: () => void }) {
  const [run, pending] = useCatalogCommand();
  const groups = canManage
    ? catalogActionGroups({
        onEdit,
        active: family.active,
        busy: pending,
        onToggle: () => run(() => toggleFamily(family.id, !family.active)),
        deleteBlocked:
          family.materials > 0 ? `Tem ${family.materials} ${family.materials === 1 ? "material" : "materiais"}` : null,
        onDelete: () =>
          run(() => deleteFamily(family.id), {
            title: `Excluir a família “${family.name}”?`,
            description: "Ela não tem materiais e sai do cadastro; o código fica livre para outra família.",
            confirmLabel: "Excluir família",
          }),
      })
    : [];
  return (
    <RowContextMenu groups={groups} render={<TableRow className={cn(!family.active && "text-muted-foreground")} />}>
      <TableCell className="num">{family.code ?? <span className="text-muted-foreground">—</span>}</TableCell>
      <TableCell>
        <Link
          href={`/inventario/materiais?familia=${family.id}`}
          className="font-medium hover:underline"
          data-copy
          draggable={false}
        >
          {family.name}
        </Link>
      </TableCell>
      <TableCell className="text-right num">{family.materials}</TableCell>
      <TableCell className="text-right num text-muted-foreground">{family.tagged}</TableCell>
      <TableCell>
        <ActiveBadge active={family.active} />
      </TableCell>
      {canManage && (
        <TableCell>
          <CatalogRowActions name={family.name} groups={groups} onEdit={onEdit} />
        </TableCell>
      )}
    </RowContextMenu>
  );
}

function FamilyForm({ family, onDone }: { family: FamilyItem | null; onDone: () => void }) {
  const [state, action, pending] = useActionState(saveFamily, initial);
  useActionToast(state);
  useEffect(() => {
    if (state.success) onDone();
  }, [state, onDone]);
  const field = (id: string) => `family-${family?.id ?? "new"}-${id}`;
  return (
    <ActionForm action={action} result={state} className="grid gap-3">
      <DialogHeader>
        <DialogTitle>{family ? `Editar ${family.name}` : "Nova família"}</DialogTitle>
        <DialogDescription>
          O código só é necessário quando as peças da família forem etiquetadas. Ele não muda depois que houver peças
          etiquetadas.
        </DialogDescription>
      </DialogHeader>
      {family && <input type="hidden" name="id" value={family.id} />}
      <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
        <div className="grid gap-1.5">
          <Label htmlFor={field("name")}>Nome</Label>
          <Input
            id={field("name")}
            name="name"
            defaultValue={family?.name}
            minLength={2}
            maxLength={80}
            placeholder="Ex.: Barracas"
            required
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={field("code")}>Código</Label>
          <Input
            id={field("code")}
            name="code"
            defaultValue={family?.code ?? ""}
            inputMode="numeric"
            pattern="[0-9]{3}"
            maxLength={3}
            placeholder="001"
            className="num"
          />
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : family ? "Salvar família" : "Cadastrar família"}
        </Button>
      </DialogFooter>
    </ActionForm>
  );
}
