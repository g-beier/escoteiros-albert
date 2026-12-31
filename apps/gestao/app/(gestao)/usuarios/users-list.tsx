"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ActionForm } from "@geas/ui/components/action-form";
import { Badge } from "@geas/ui/components/badge";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { confirmSubmit } from "@geas/ui/components/confirm-dialog";
import { EmptyState } from "@geas/ui/components/empty-state";
import { FilterBar, FilterField } from "@geas/ui/components/filter-bar";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { OptionCombobox, OptionSelect, type Option } from "@geas/ui/components/option-controls";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { PERMISSION_GROUPS } from "@/lib/permission-labels";
import type { GroupUser, PermissionPreset } from "@/lib/server/users";
import { inviteUser, linkAssociate, removeUser } from "./actions";
import { PermissionsSummary } from "./permissions-summary";
import { withToast } from "./with-toast";

const PERMISSION_OPTIONS: Option[] = PERMISSION_GROUPS.flatMap(({ title, items }) =>
  Object.entries(items).map(([value, { label }]) => ({ value, label, detail: title })),
);

export function InviteCard({ presets }: { presets: PermissionPreset[] }) {
  // `sent` conta os cadastros: muda a key dos campos e os limpa depois de cada sucesso.
  const [state, action, pending] = useActionState(
    async (previous: ActionResult & { sent: number }, formData: FormData) => {
      const result = await withToast(inviteUser)(previous, formData);
      return { ...result, sent: previous.sent + (result.success ? 1 : 0) };
    },
    { sent: 0 },
  );
  return (
    <SectionCard>
      <SectionHeader title="Cadastrar usuário" description="A pessoa entra com a conta Google deste e-mail." />
      <div className="p-4">
        <ActionForm
          action={action}
          result={state}
          className="grid items-end gap-3 sm:grid-cols-[minmax(240px,1fr)_minmax(200px,18rem)_auto]"
        >
          <InviteFields key={state.sent} presets={presets} />
          <Button type="submit" disabled={pending}>
            {pending ? "Cadastrando…" : "Cadastrar"}
          </Button>
        </ActionForm>
      </div>
    </SectionCard>
  );
}

function InviteFields({ presets }: { presets: PermissionPreset[] }) {
  const [presetId, setPresetId] = useState("");
  return (
    <>
      <div className="grid gap-1.5">
        <Label htmlFor="invite-email">E-mail da conta Google</Label>
        <Input id="invite-email" name="email" type="email" placeholder="nome@gmail.com" autoComplete="off" required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="invite-preset">Modelo de permissões</Label>
        <OptionSelect
          id="invite-preset"
          value={presetId}
          onValueChange={setPresetId}
          emptyLabel="Nenhuma permissão"
          options={presets.map(({ id, name }) => ({ value: id, label: name }))}
        />
        <input type="hidden" name="presetId" value={presetId} />
      </div>
    </>
  );
}

export function UsersList({
  users,
  associates,
  presets,
  currentUserId,
  permission,
}: {
  users: GroupUser[];
  associates: Option[];
  presets: PermissionPreset[];
  currentUserId: string;
  /** Filtro "Quem pode": a lista já vem filtrada. */
  permission: string | null;
}) {
  const router = useRouter();
  const [filtering, startTransition] = useTransition();
  return (
    <>
      <FilterBar aria-busy={filtering}>
        <FilterField label="Quem pode" htmlFor="users-permission">
          <OptionCombobox
            id="users-permission"
            className="w-72 max-w-full"
            value={permission ?? ""}
            options={PERMISSION_OPTIONS}
            placeholder="Escolha uma permissão"
            onValueChange={(code) =>
              startTransition(() =>
                router.replace(code ? `/usuarios?pode=${encodeURIComponent(code)}` : "/usuarios", { scroll: false }),
              )
            }
          />
        </FilterField>
      </FilterBar>
      <SectionCard>
        <SectionHeader title="Pessoas com acesso">
          <SectionCount>
            {users.length} {users.length === 1 ? "usuário" : "usuários"}
          </SectionCount>
        </SectionHeader>
        {users.length === 0 ? (
          <EmptyState art="filtered" title="Ninguém tem esta permissão." />
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[960px]">
              <TableCaption className="sr-only">Usuários com acesso ao grupo</TableCaption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Usuário</TableHead>
                  <TableHead>O que pode</TableHead>
                  <TableHead className="w-80">Associado</TableHead>
                  <TableHead className="w-48">
                    <span className="sr-only">Opções</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <UserRow
                    key={user.userId}
                    user={user}
                    associates={associates}
                    preset={presets.find(
                      ({ permissions }) =>
                        permissions.length === user.permissions.length &&
                        permissions.every((code) => user.permissions.includes(code)),
                    )}
                    self={user.userId === currentUserId}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>
    </>
  );
}

function UserRow({
  user,
  associates,
  preset,
  self,
}: {
  user: GroupUser;
  associates: Option[];
  /** Modelo com exatamente as permissões da pessoa. */
  preset?: PermissionPreset;
  self: boolean;
}) {
  const [associateId, setAssociateId] = useState(user.associateId ?? "");
  const [, link, linking] = useActionState(withToast(linkAssociate), {});
  const [, remove, removing] = useActionState(withToast(removeUser), {});
  return (
    <TableRow>
      <TableCell>
        <span className="font-semibold">{user.email}</span>
        {self && <span className="text-muted-foreground"> (você)</span>}
        {!user.signedIn && (
          <Badge variant="caution" className="ml-2">
            Ainda não entrou
          </Badge>
        )}
      </TableCell>
      <TableCell className="whitespace-normal">
        {preset && <span className="block">{preset.name}</span>}
        <PermissionsSummary codes={user.permissions} />
      </TableCell>
      <TableCell>
        <form action={link} className="flex items-center gap-2">
          <input type="hidden" name="userId" value={user.userId} />
          <input type="hidden" name="email" value={user.email} />
          <input type="hidden" name="associateId" value={associateId} />
          <Label className="sr-only" htmlFor={`associate-${user.userId}`}>
            Associado ligado ao acesso de {user.email}
          </Label>
          <OptionCombobox
            id={`associate-${user.userId}`}
            value={associateId}
            onValueChange={setAssociateId}
            options={associates}
            placeholder="Nenhum"
            className="w-56"
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={linking || associateId === (user.associateId ?? "")}
            aria-label={`Salvar associado de ${user.email}`}
          >
            Salvar
          </Button>
        </form>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Link
            href={`/usuarios/${user.userId}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
            aria-label={`Permissões de ${user.email}`}
          >
            Permissões
          </Link>
          {!self && (
            <form
              action={remove}
              onSubmit={(event) =>
                confirmSubmit(
                  event,
                  {
                    title: `Remover o acesso de ${user.email}?`,
                    description:
                      "A pessoa sai do grupo, e as sessões abertas dela caem na hora. O que ela registrou continua.",
                    confirmLabel: "Remover acesso",
                    destructive: true,
                  },
                  remove,
                )
              }
            >
              <input type="hidden" name="userId" value={user.userId} />
              <input type="hidden" name="email" value={user.email} />
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={removing}
                aria-label={`Remover acesso de ${user.email}`}
              >
                Remover
              </Button>
            </form>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
