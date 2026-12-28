import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { MODULE_ROLE_LABELS, ROLE_MODULES, ROLE_MODULE_LABELS } from "@geas/ui/lib/roles";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { listGroupUsers, userPermissions } from "@/lib/server/users";
import { pageSession } from "@/lib/server/session";
import { saveUserPermissions } from "../actions";
import { PermissionsForm } from "./permissions-form";

/** Permissões de uma pessoa: as que já valem sozinhas (docs/permissoes.md); as outras seguem o papel em cada módulo. */
export default async function UserPermissionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, member } = await pageSession();
  if (!member?.can("usuarios:gerenciar")) notFound();
  const { id } = await params;
  const person = (await listGroupUsers(member.db, member.groupId)).find((entry) => entry.userId === id);
  if (!person) notFound();
  const held = await userPermissions(member.db, member.groupId, person.userId);
  const roles = ROLE_MODULES.map(
    (module) => `${ROLE_MODULE_LABELS[module]}: ${MODULE_ROLE_LABELS[person.roles[module]]}`,
  );

  return (
    <div className="shell">
      <GestaoHeader current="/usuarios" member={member} />
      <PageBody>
        <PageHeader
          title="Permissões"
          crumbs={[{ label: "Administração" }, { label: "Usuários", href: "/usuarios" }, { label: person.email }]}
          description={`${roles.join(" · ")}. O que não está nesta tela segue o papel em cada módulo.`}
        />
        <PermissionsForm
          userId={person.userId}
          email={person.email}
          self={person.userId === user.id}
          held={held}
          save={saveUserPermissions}
        />
      </PageBody>
    </div>
  );
}
