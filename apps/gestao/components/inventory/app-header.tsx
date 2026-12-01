import { AppHeader as SharedHeader } from "@geas/ui";
import { AccountMenu } from "@/components/shell/account-menu";
import { quickLink } from "@/components/shell/gestao-header";
import { Brand } from "@/components/shell/brand";
import { SETTINGS_HOME } from "@/components/inventory/settings-tabs";
import { roleLabel, type Member } from "@/lib/server/session";

/**
 * Menu = 2º segmento da rota (/inventario/<menu>); a raiz /inventario abre Materiais; Divisões e Famílias ficam em Configurações (engrenagem).
 * Registro rápido (raio, telas de celular) só para quem registra (Colaborador ou mais).
 */
const sections = [
  {
    href: "/inventario/materiais",
    label: "Materiais",
    match: (path: string) => path.startsWith("/inventario/materiais"),
  },
  {
    href: "/inventario/movimentacoes",
    label: "Movimentações",
    match: (path: string) => path.startsWith("/inventario/movimentacoes"),
  },
];

export function AppHeader({ current, member }: { current: string; member: Member }) {
  return (
    <SharedHeader
      brand={<Brand module="inventario" />}
      navigation={sections.map((item) => ({ href: item.href, label: item.label, active: item.match(current) }))}
      settings={{
        href: SETTINGS_HOME,
        label: "Configurações",
        active: current.startsWith("/inventario/configuracoes"),
      }}
      quick={quickLink(member, current)}
      account={<AccountMenu member={member} role={roleLabel(member.inventory)} current={current} />}
    />
  );
}
