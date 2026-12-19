"use client";

import { useActionState, useEffect, useState } from "react";
import { Link } from "@geas/ui/components/link";
import {
  deleteImportProfile,
  renameImportProfile,
  type CatalogFormState,
} from "@/app/(financeiro)/financeiro/configuracoes/actions";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Badge } from "@geas/ui/components/badge";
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
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { dateBR } from "@/lib/format";
import type { ProfileAccountUse } from "@/lib/finance/import-flow";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { ActionForm } from "@geas/ui/components/action-form";
import { EmptyState } from "@geas/ui/components/empty-state";
import { catalogActionGroups, CatalogRowActions, useCatalogCommand } from "@/components/shell/catalog-row";
import { RowContextMenu } from "@/components/shell/row-actions";

export type ProfileItem = {
  id: string;
  name: string;
  format: string;
  summary: string;
  updatedAt: string;
  accounts: ProfileAccountUse[];
};

const initial: CatalogFormState = {};

/** Perfis de leitura do extrato OFX: em que contas foram usados, renomear e excluir. */
export function ProfilesManager({ profiles }: { profiles: ProfileItem[] }) {
  const [renaming, setRenaming] = useState<ProfileItem | null>(null);
  return (
    <SectionCard aria-labelledby="profiles-title">
      <SectionHeader
        title="Perfis de leitura"
        titleId="profiles-title"
        description={
          <>
            Criados e atualizados ao importar em{" "}
            <Link href="/financeiro/extrato/importar" className="underline">
              Extrato › Importar
            </Link>
            ; ajustes de leitura (separar MEMO, prefixos, linhas a ignorar) se mudam lá.
          </>
        }
      >
        <SectionCount>
          {profiles.length} {profiles.length === 1 ? "perfil" : "perfis"}
        </SectionCount>
      </SectionHeader>
      {profiles.length === 0 ? (
        <EmptyState title="Nenhum perfil ainda. O primeiro é salvo na primeira importação de extrato." />
      ) : (
        <Table>
          <TableCaption className="sr-only">Perfis de leitura do grupo</TableCaption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Perfil</TableHead>
              <TableHead>Contas</TableHead>
              <TableHead>Ajustes de leitura</TableHead>
              <TableHead>Atualizado</TableHead>
              <TableHead className="w-20">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {profiles.map((profile) => (
              <ProfileRow key={profile.id} profile={profile} onRename={() => setRenaming(profile)} />
            ))}
          </TableBody>
        </Table>
      )}
      <Dialog
        open={renaming !== null}
        onOpenChange={(open) => {
          if (!open) setRenaming(null);
        }}
      >
        <DialogContent className="w-[min(28rem,calc(100%-2rem))]">
          {renaming && <RenameForm key={renaming.id} profile={renaming} onDone={() => setRenaming(null)} />}
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}

function ProfileRow({ profile, onRename }: { profile: ProfileItem; onRename: () => void }) {
  const [run] = useCatalogCommand();
  const current = profile.accounts.filter((use) => use.current);
  const warning = current.length
    ? `É o perfil atual de ${current.map((use) => use.accountName).join(", ")}: a próxima importação começa com sugestões. `
    : "";
  const groups = catalogActionGroups({
    onEdit: onRename,
    onDelete: () =>
      run(
        () => {
          const data = new FormData();
          data.set("id", profile.id);
          return deleteImportProfile({}, data);
        },
        {
          title: `Excluir o perfil “${profile.name}”?`,
          description: `${warning}As importações feitas com ele continuam.`,
          confirmLabel: "Excluir perfil",
        },
      ),
  });
  return (
    <RowContextMenu groups={groups} render={<TableRow />}>
      <TableCell>
        <div className="font-medium">{profile.name}</div>
        {profile.format !== "ofx" && (
          <div className="text-xs text-muted-foreground">
            Formato {profile.format.toUpperCase()}: não é mais usado na importação
          </div>
        )}
      </TableCell>
      <TableCell>
        {profile.accounts.length === 0 ? (
          <span className="text-muted-foreground">Nenhuma importação</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {profile.accounts.map((use) => (
              <Badge
                key={use.accountId}
                variant={use.current ? "secondary" : "outline"}
                title={
                  use.current
                    ? "Perfil da última importação desta conta: é aplicado na próxima"
                    : "Usado em importações anteriores desta conta"
                }
              >
                {use.accountName} <span className="num">({use.imports})</span>
                {use.current ? " · atual" : ""}
              </Badge>
            ))}
          </div>
        )}
      </TableCell>
      <TableCell className="text-muted-foreground">{profile.summary}</TableCell>
      <TableCell className="num">{dateBR(profile.updatedAt.slice(0, 10))}</TableCell>
      <TableCell>
        <CatalogRowActions name={profile.name} groups={groups} onEdit={onRename} />
      </TableCell>
    </RowContextMenu>
  );
}

function RenameForm({ profile, onDone }: { profile: ProfileItem; onDone: () => void }) {
  const [state, action, pending] = useActionState(renameImportProfile, initial);
  useActionToast(state);
  useEffect(() => {
    if (state.success) onDone();
  }, [state, onDone]);
  return (
    <ActionForm action={action} result={state} className="grid gap-3">
      <DialogHeader>
        <DialogTitle>Renomear perfil</DialogTitle>
        <DialogDescription>O nome aparece na importação e nas importações recentes.</DialogDescription>
      </DialogHeader>
      <input type="hidden" name="id" value={profile.id} />
      <div className="grid gap-1.5">
        <Label htmlFor={`profile-name-${profile.id}`}>Nome do perfil</Label>
        <Input
          id={`profile-name-${profile.id}`}
          name="name"
          defaultValue={profile.name}
          minLength={2}
          maxLength={80}
          required
          autoFocus
          placeholder="Ex.: Nubank OFX"
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Salvar nome"}
        </Button>
      </DialogFooter>
    </ActionForm>
  );
}
