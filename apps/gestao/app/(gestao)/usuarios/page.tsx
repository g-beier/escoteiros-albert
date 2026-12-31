import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { isPermission } from "@/lib/permissions";
import { linkableAssociates, listGroupUsers, listPresets } from "@/lib/server/users";
import { pageSession } from "@/lib/server/session";
import { InviteCard, UsersList } from "./users-list";
import { UsersTabs } from "./users-tabs";

export const metadata = { title: "Usuários" };

/** Usuários: quem tem acesso, o que pode (resumo) e quem tem certa permissão (`?pode=`). Só com `usuarios:gerenciar`. */
export default async function UsersPage({ searchParams }: { searchParams: Promise<{ pode?: string }> }) {
  const { user, member } = await pageSession();
  if (!member?.can("usuarios:gerenciar")) notFound();
  const { pode } = await searchParams;
  const permission = pode && isPermission(pode) ? pode : null;
  const [users, associates, presets] = await Promise.all([
    listGroupUsers(member.db, member.groupId),
    linkableAssociates(member.db, member.groupId),
    listPresets(member.db, member.groupId),
  ]);

  return (
    <div className="shell">
      <GestaoHeader current="/usuarios" member={member} />
      <PageBody>
        <PageHeader
          title="Usuários"
          tabs={<UsersTabs current="pessoas" />}
          crumbs={[{ label: "Administração" }, { label: "Usuários" }]}
          description="Cadastre o e-mail da conta Google de cada pessoa e escolha o que ela pode. Um modelo preenche a lista; em Permissões, ela se ajusta uma a uma."
        />
        <InviteCard presets={presets} />
        <UsersList
          users={permission ? users.filter((entry) => entry.permissions.includes(permission)) : users}
          associates={associates}
          presets={presets}
          currentUserId={user.id}
          permission={permission}
        />
      </PageBody>
    </div>
  );
}
