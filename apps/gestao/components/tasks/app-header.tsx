import { AppHeader as SharedHeader } from "@geas/ui";
import { AccountMenu } from "@/components/shell/account-menu";
import { quickLink } from "@/components/shell/gestao-header";
import { Brand } from "@/components/shell/brand";
import { roleLabel, type Member } from "@/lib/server/session";
import { permittedSettings } from "@/lib/tasks/access";

/** Configurações do módulo (engrenagem): plano do ano, áreas e órgãos. */
export const TASKS_SETTINGS_HOME = "/acoes/configuracoes";
const isSettingsPath = (path: string) => path.startsWith("/acoes/configuracoes");

/** Menu = 2º segmento da rota (/acoes/<menu>). A página do mês é a tela principal; o detalhe de uma ação
 * (/acoes/<id>) fica sob "Ações". */
const under = (prefix: string) => (path: string) => path === prefix || path.startsWith(`${prefix}/`);
const MENU = [
  { href: "/acoes/mes", label: "Acompanhamento", match: under("/acoes/mes") },
  { href: "/acoes/calendario", label: "Calendário", match: under("/acoes/calendario") },
  { href: "/acoes/eventos", label: "Eventos", match: under("/acoes/eventos") },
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
      settings={
        permittedSettings(member).length
          ? { href: TASKS_SETTINGS_HOME, label: "Configurações", active: isSettingsPath(current) }
          : undefined
      }
      quick={quickLink(member, current)}
      account={<AccountMenu member={member} role={roleLabel(member.tasks)} current={current} />}
    />
  );
}
