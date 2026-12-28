import { UserMenu, type AdminLink } from "@geas/ui";
import { Link } from "@geas/ui/components/link";
import { logout } from "@/app/(gestao)/login/actions";
import { OfflineQueue } from "@/components/shell/offline-queue";
import { HELP_PATH } from "@/lib/ajuda";
import type { Member } from "@/lib/server/session";
import { SPACES_ADMIN_PATH } from "@/lib/tasks/bookings";

/**
 * Telas de administração, comuns a todos os módulos, no menu da conta (e não nas Configurações de um módulo):
 * Usuários (quem administra algum módulo), Espaços da sede (`espacos:configurar`) e Importar (`dados:importar`).
 */
export function adminLinks(member: Member, current: string): AdminLink[] {
  return [
    ...(member.can("usuarios:gerenciar")
      ? [{ href: "/usuarios", label: "Usuários", active: current.startsWith("/usuarios") }]
      : []),
    ...(member.can("espacos:configurar")
      ? [{ href: SPACES_ADMIN_PATH, label: "Espaços da sede", active: current.startsWith(SPACES_ADMIN_PATH) }]
      : []),
    ...(member.can("dados:importar")
      ? [{ href: "/importar", label: "Importar dados", active: current.startsWith("/importar") }]
      : []),
  ];
}

/** Ajuda, para todo membro: os guias dos módulos e os procedimentos do Grupo. */
export function helpLinks(current: string): AdminLink[] {
  return [{ href: HELP_PATH, label: "Central de ajuda", active: current.startsWith(HELP_PATH) }];
}

/** A conta dentro do Menu, no celular (ali o menu da conta não aparece): e-mail, Administração e Sair. */
export function AccountLinks({ member, current }: { member: Member; current: string }) {
  return (
    <>
      <p>{member.user.email}</p>
      {adminLinks(member, current).map((link) => (
        <Link key={link.href} href={link.href} aria-current={link.active ? "page" : undefined}>
          {link.label}
        </Link>
      ))}
      <form action={logout}>
        <button type="submit">Sair</button>
      </form>
    </>
  );
}

/**
 * Menu da conta de todos os cabeçalhos do Gestão: e-mail, Ajuda, Administração e Sair. Antes dele, a fila do registro
 * rápido sem sinal ("N na fila"), que só aparece com algo guardado e envia sozinha quando a conexão volta.
 */
export function AccountMenu({ member, current }: { member: Member; current: string }) {
  return (
    <>
      <OfflineQueue userId={member.user.id} />
      <UserMenu
        email={member.user.email}
        logoutAction={logout}
        adminLinks={adminLinks(member, current)}
        helpLinks={helpLinks(current)}
      />
    </>
  );
}
