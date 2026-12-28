import { AppHeader as SharedHeader } from "@geas/ui";
import { AccountMenu } from "@/components/shell/account-menu";
import { quickLink } from "@/components/shell/gestao-header";
import { Brand } from "@/components/shell/brand";
import { associatesSections, permittedSettings, type AssociatesSection } from "@/lib/associates/access";
import { roleLabel, type Member } from "@/lib/server/session";

const isSettingsPath = (path: string) => path.startsWith("/associados/configuracoes");
/** Menu = 2º segmento da rota (/associados/<menu>); a lista é a raiz do módulo. */
const isControlPath = (path: string) => path.startsWith("/associados/controle");
const isAttendancePath = (path: string) => path.startsWith("/associados/frequencia");
const isTrainingPath = (path: string) => path.startsWith("/associados/formacao");
/** Visão do grupo e a linha do tempo de cada um (/associados/<id>/vida-escoteira). */
const isLifePath = (path: string) => path.startsWith("/associados/vida-escoteira") || path.endsWith("/vida-escoteira");
const MATCH: Record<AssociatesSection, (path: string) => boolean> = {
  lista: (path) =>
    path.startsWith("/associados") &&
    ![isSettingsPath, isControlPath, isLifePath, isAttendancePath, isTrainingPath].some((is) => is(path)),
  "vida-escoteira": isLifePath,
  frequencia: isAttendancePath,
  formacao: isTrainingPath,
  controle: isControlPath,
};

/** Só o que a pessoa pode abrir; a engrenagem vai para a primeira aba permitida. */
export function AppHeader({ current, member }: { current: string; member: Member }) {
  const [tab] = permittedSettings(member);
  return (
    <SharedHeader
      brand={<Brand module="associados" />}
      navigation={associatesSections(member).map(({ section, label, href }) => ({
        href,
        label,
        active: MATCH[section](current),
      }))}
      settings={
        tab && { href: `/associados/configuracoes/${tab}`, label: "Configurações", active: isSettingsPath(current) }
      }
      quick={quickLink(member, current)}
      account={<AccountMenu member={member} role={roleLabel(member.associates)} current={current} />}
    />
  );
}
