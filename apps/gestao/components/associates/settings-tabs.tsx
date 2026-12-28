import { SectionTabs, type Crumb } from "@geas/ui";
import { permittedSettings, type AssociatesViewer, type SettingsTab } from "@/lib/associates/access";

export const SETTINGS_LABELS: Record<SettingsTab, string> = {
  secoes: "Seções e equipes",
  itens: "Itens de controle",
  frequencia: "Frequência",
  site: "Site",
  excluidos: "Excluídos",
  historico: "Histórico",
};

/** Caminho das telas de Configurações: Início › Associados › Configurações › aba. */
export function settingsCrumbs(current: SettingsTab): Crumb[] {
  return [
    { label: "Associados", href: "/associados" },
    { label: "Configurações", href: "/associados/configuracoes" },
    { label: SETTINGS_LABELS[current] },
  ];
}

/** Configurações: só as abas que a pessoa pode mudar. Importar é tela comum, no menu da conta (Administração). */
export function SettingsTabs({ current, member }: { current: SettingsTab; member: AssociatesViewer }) {
  const tabs = permittedSettings(member).map((tab) => ({
    href: `/associados/configuracoes/${tab}`,
    label: SETTINGS_LABELS[tab],
    active: tab === current,
  }));
  return <SectionTabs label="Configurações" tabs={tabs} />;
}
