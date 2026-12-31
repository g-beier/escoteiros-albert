import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { listGroupUsers, listPresets } from "@/lib/server/users";
import { pageSession } from "@/lib/server/session";
import { saveUserPermissions } from "../actions";
import { EndSessionsButton } from "./end-sessions";
import { PermissionsForm } from "./permissions-form";

export const metadata = { title: "Permissões" };

/** Permissões de uma pessoa: a lista dela, uma a uma ou preenchida com um modelo (docs/permissoes.md). */
export default async function UserPermissionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, member } = await pageSession();
  if (!member?.can("usuarios:gerenciar")) notFound();
  const { id } = await params;
  const [people, presets] = await Promise.all([
    listGroupUsers(member.db, member.groupId),
    listPresets(member.db, member.groupId),
  ]);
  const person = people.find((entry) => entry.userId === id);
  if (!person) notFound();

  return (
    <div className="shell">
      <GestaoHeader current="/usuarios" member={member} />
      <PageBody>
        <PageHeader
          title="Permissões"
          crumbs={[{ label: "Administração" }, { label: "Usuários", href: "/usuarios" }, { label: person.email }]}
          description={`O que ${person.email} pode ver e fazer.`}
          actions={
            <>
              <EndSessionsButton userId={person.userId} email={person.email} self={person.userId === user.id} />
              <Link
                href="/ajuda/geral/o-que-cada-permissao-permite"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                O que cada uma permite
              </Link>
            </>
          }
        />
        <PermissionsForm
          userId={person.userId}
          self={person.userId === user.id}
          held={person.permissions}
          presets={presets}
          save={saveUserPermissions}
        />
      </PageBody>
    </div>
  );
}
