import { AppHeader as SharedHeader } from "@geas/ui";
import { AccountMenu } from "@/components/shell/account-menu";
import { quickLink } from "@/components/shell/gestao-header";
import { Brand } from "@/components/shell/brand";
import { roleLabel, type Member } from "@/lib/server/session";

/** Configurações do módulo (engrenagem): plano do ano, áreas, órgãos e espaços. */
export const TASKS_SETTINGS_HOME = "/acoes/configuracoes/plano";
const isSettingsPath = (path: string) => path.startsWith("/acoes/configuracoes");

/** Menu = 2º segmento da rota (/acoes/<menu>). A página do mês é a tela principal; o detalhe de uma ação
 * (/acoes/<id>) fica sob "Ações". */
const under = (prefix: string) => (path: string) => path === prefix || path.startsWith(`${prefix}/`);
const MENU = [
  { href: "/acoes/mes", label: "Mês", match: under("/acoes/mes") },
  { href: "/acoes/linha-do-tempo", label: "Linha do tempo", match: under("/acoes/linha-do-tempo") },
  { href: "/acoes/eventos", label: "Eventos", match: under("/acoes/eventos") },
  { href: "/acoes/presenca", label: "Presença", match: under("/acoes/presenca") },
  { href: "/acoes/espacos", label: "Espaços", match: under("/acoes/espacos") },
];
const isListPath = (path: string) =>
  path.startsWith("/acoes") &&
  !isSettingsPath(path) &&
  !path.startsWith("/acoes/relatorios") &&
  !MENU.some((item) => item.match(path));

export function AppHeader({ current, member }: { current: string; member: Member }) {
  const navigation = [MENU[0], { href: "/acoes/lista", label: "Ações", match: isListPath }, ...MENU.slice(1)];
  return (
    <SharedHeader
      brand={<Brand module="acoes" />}
      navigation={navigation.map((item) => ({ href: item.href, label: item.label, active: item.match(current) }))}
      settings={{ href: TASKS_SETTINGS_HOME, label: "Configurações", active: isSettingsPath(current) }}
      quick={quickLink(member, current)}
      account={<AccountMenu member={member} role={roleLabel(member.tasks)} current={current} />}
    />
  );
}
