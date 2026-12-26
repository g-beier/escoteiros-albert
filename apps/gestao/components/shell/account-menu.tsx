import { UserMenu, type AdminLink } from "@geas/ui";
import { logout } from "@/app/(gestao)/login/actions";
import { OfflineQueue } from "@/components/shell/offline-queue";
import { HELP_PATH } from "@/lib/ajuda";
import type { Member } from "@/lib/server/session";
import { SPACES_ADMIN_PATH } from "@/lib/tasks/bookings";

/**
 * Telas de administração, comuns a todos os módulos, no menu da conta (e não nas Configurações de um módulo):
 * Usuários (quem administra algum módulo), Espaços da sede (Editor das Ações) e Importar (Editor do Associados, do Inventário ou das Ações,
 * Administrador do Financeiro; os mesmos que a tela /importar aceita).
 */
export function adminLinks(member: Member, current: string): AdminLink[] {
  return [
    ...(member.managesUsers ? [{ href: "/usuarios", label: "Usuários", active: current.startsWith("/usuarios") }] : []),
    ...(member.tasks.canReview
      ? [{ href: SPACES_ADMIN_PATH, label: "Espaços da sede", active: current.startsWith(SPACES_ADMIN_PATH) }]
      : []),
    ...(member.associates.canReview || member.inventory.canReview || member.finance.canAdmin || member.tasks.canReview
      ? [{ href: "/importar", label: "Importar dados", active: current.startsWith("/importar") }]
      : []),
  ];
}

/** Ajuda, para todo membro: os guias dos módulos e os procedimentos do Grupo. */
export function helpLinks(current: string): AdminLink[] {
  return [{ href: HELP_PATH, label: "Central de ajuda", active: current.startsWith(HELP_PATH) }];
}

/**
 * Menu da conta de todos os cabeçalhos do Gestão: e-mail, papel, Ajuda, Administração e Sair. Antes dele, a fila do registro
 * rápido sem sinal ("N na fila"), que só aparece com algo guardado e envia sozinha quando a conexão volta.
 */
export function AccountMenu({ member, role, current }: { member: Member; role: string; current: string }) {
  return (
    <>
      <OfflineQueue userId={member.user.id} />
      <UserMenu
        email={member.user.email}
        role={role}
        logoutAction={logout}
        adminLinks={adminLinks(member, current)}
        helpLinks={helpLinks(current)}
      />
    </>
  );
}
