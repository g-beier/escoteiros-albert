import { AppHeader, type AppNavItem, type GeasApp } from "@geas/ui";
import { AppMenu } from "@geas/ui/components/app-menu";
import { AccountLinks, AccountMenu } from "@/components/shell/account-menu";
import { NoticesBell } from "@/components/shell/notices-bell";
import { HeaderSearch } from "@/components/shell/header-search";
import { HELP_PATH } from "@/lib/ajuda";
import { COMMON_SCREENS, menuScreens, moduleMenus } from "@/lib/navigation";
import type { Member } from "@/lib/server/session";

/** Registro rápido no cabeçalho de todas as telas, para quem registra em um módulo ou responde à previsão. */
function quickLink(member: Member, current: string): AppNavItem | undefined {
  const canQuick =
    !!member.associateId ||
    member.can("financeiro:lancar") ||
    member.can("inventario:movimentar") ||
    member.can("associados:editar-cadastro") ||
    member.can("frequencia:lancar") ||
    member.can("acoes:marcar-minhas");
  return canQuick ? { href: "/rapido", label: "Registro rápido", active: current.startsWith("/rapido") } : undefined;
}

/** O Início e o Registro rápido têm a própria busca na página: ali o cabeçalho não repete o botão. */
const hasOwnSearch = (current: string) => current === "/" || current.startsWith("/rapido");

/**
 * Cabeçalho de todas as telas: Menu com os módulos da pessoa (`lib/navigation.ts`), busca, Registro rápido, sininho (quem vê as
 * Ações) e conta.
 * Com `module`, a segunda linha traz as áreas dele; nas telas comuns (Início, Usuários, Importar) ela não existe.
 */
export function GestaoHeader({
  current,
  member,
  module = "gestao",
}: {
  current: string;
  member: Member;
  module?: GeasApp;
}) {
  const menus = moduleMenus(member, current);
  const here = menus.find((menu) => menu.app === module);
  // a Ajuda, para todo membro: os guias dos módulos e os procedimentos do Grupo
  const common = [...COMMON_SCREENS, { href: HELP_PATH, label: "Central de ajuda" }];
  return (
    <AppHeader
      title={here?.label ?? "Gestão"}
      menu={
        <AppMenu
          modules={menus}
          current={here?.app}
          common={common}
          account={<AccountLinks member={member} current={current} />}
          pendingUrl="/menu/pendencias"
        />
      }
      search={hasOwnSearch(current) ? undefined : <HeaderSearch screens={menuScreens(menus, common)} />}
      navigation={here?.areas}
      settings={here?.settings}
      quick={quickLink(member, current)}
      notices={member.can("acoes:ver") ? <NoticesBell /> : undefined}
      account={<AccountMenu member={member} current={current} />}
    />
  );
}
