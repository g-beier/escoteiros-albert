import { SectionTabs, type Crumb } from "@geas/ui";
import { permittedSettings, type InventoryViewer, type SettingsTab } from "@/lib/inventory/access";

export const SETTINGS_LABELS: Record<SettingsTab, string> = {
  divisoes: "Divisões",
  familias: "Famílias",
  historico: "Histórico",
};

/** Caminho das telas de Configurações: Início › Inventário › Configurações › aba. */
export function settingsCrumbs(current: SettingsTab): Crumb[] {
  return [
    { label: "Inventário", href: "/inventario" },
    { label: "Configurações", href: "/inventario/configuracoes" },
    { label: SETTINGS_LABELS[current] },
  ];
}

/** Configurações: só as abas que a pessoa pode abrir. Usuários e Importar são telas comuns, no menu da conta (Administração). */
export function SettingsTabs({ current, member }: { current: SettingsTab; member: InventoryViewer }) {
  const tabs = permittedSettings(member).map((tab) => ({
    href: `/inventario/configuracoes/${tab}`,
    label: SETTINGS_LABELS[tab],
    active: tab === current,
  }));
  return <SectionTabs label="Configurações" tabs={tabs} />;
}
