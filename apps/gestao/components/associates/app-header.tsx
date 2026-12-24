import { AppHeader as SharedHeader } from "@geas/ui";
import { AccountMenu } from "@/components/shell/account-menu";
import { quickLink } from "@/components/shell/gestao-header";
import { Brand } from "@/components/shell/brand";
import { roleLabel, type Member } from "@/lib/server/session";

/** Configurações do módulo (engrenagem): seções e equipes, itens de controle. */
export const ASSOCIATES_SETTINGS_HOME = "/associados/configuracoes/secoes";
const isSettingsPath = (path: string) => path.startsWith("/associados/configuracoes");

/** Menu = 2º segmento da rota (/associados/<menu>); a lista é a raiz do módulo. */
const isControlPath = (path: string) => path.startsWith("/associados/controle");
const isAttendancePath = (path: string) => path.startsWith("/associados/frequencia");
const isTrainingPath = (path: string) => path.startsWith("/associados/formacao");
/** Visão do grupo e a linha do tempo de cada um (/associados/<id>/vida-escoteira). */
const isLifePath = (path: string) => path.startsWith("/associados/vida-escoteira") || path.endsWith("/vida-escoteira");
const sections = [
  {
    href: "/associados",
    label: "Associados",
    match: (path: string) =>
      path.startsWith("/associados") &&
      !isSettingsPath(path) &&
      !isControlPath(path) &&
      !isLifePath(path) &&
      !isAttendancePath(path) &&
      !isTrainingPath(path),
  },
  { href: "/associados/vida-escoteira", label: "Vida escoteira", match: isLifePath },
  { href: "/associados/frequencia", label: "Frequência", match: isAttendancePath },
  { href: "/associados/formacao", label: "Formação", match: isTrainingPath },
  { href: "/associados/controle", label: "Controle de dados", match: isControlPath },
];

export function AppHeader({ current, member }: { current: string; member: Member }) {
  return (
    <SharedHeader
      brand={<Brand module="associados" />}
      navigation={sections.map((item) => ({ href: item.href, label: item.label, active: item.match(current) }))}
      settings={{ href: ASSOCIATES_SETTINGS_HOME, label: "Configurações", active: isSettingsPath(current) }}
      quick={quickLink(member, current)}
      account={<AccountMenu member={member} role={roleLabel(member.associates)} current={current} />}
    />
  );
}
