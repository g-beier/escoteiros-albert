import type { ComponentProps } from "react";
import { IconHelpCircle } from "@tabler/icons-react";
import { PageHeader as SharedPageHeader, SectionTabs, type Crumb, type Tab } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { permittedSettings, type FinanceViewer, type SettingsTab } from "@/lib/finance/access";

export { PageBody, SectionTabs } from "@geas/ui";

const MODULE_CRUMB: Crumb = { label: "Financeiro", href: "/financeiro" };

/** Cabeçalho das telas do Financeiro: o caminho ganha "Financeiro" logo depois de Início. */
export function PageHeader({ crumbs, ...props }: ComponentProps<typeof SharedPageHeader>) {
  return <SharedPageHeader {...props} crumbs={crumbs?.length ? [MODULE_CRUMB, ...crumbs] : crumbs} />;
}
export type { Crumb, PageWidth, Tab } from "@geas/ui";

export type EntryView = "movimentacoes" | "detalhamento" | "realizado";

/** Visões de Lançamentos. `hrefs` permite levar os filtros da lista de uma visão para a outra. */
export function EntryViewTabs({ current, hrefs }: { current: EntryView; hrefs?: Partial<Record<EntryView, string>> }) {
  const href = (view: EntryView) => hrefs?.[view] ?? `/financeiro/lancamentos/${view}`;
  return (
    <SectionTabs
      label="Visões"
      tabs={[
        { href: href("movimentacoes"), label: "Movimentações", active: current === "movimentacoes" },
        { href: href("detalhamento"), label: "Detalhamento", active: current === "detalhamento" },
        { href: href("realizado"), label: "Realizado", active: current === "realizado" },
      ]}
    />
  );
}

/** "Como funciona?" do Extrato: o guia de importar e conciliar o mês (`content/ajuda/financeiro/conciliar-o-mes.md`). */
export function HowItWorks() {
  return (
    <Link href="/ajuda/financeiro/conciliar-o-mes" className={buttonVariants({ variant: "outline", size: "sm" })}>
      <IconHelpCircle data-icon="inline-start" aria-hidden /> Como funciona?
    </Link>
  );
}

/** Área do Extrato: a mesma conta segue de uma aba para a outra. */
export function ExtratoTabs({ current, accountId }: { current: "conciliar" | "importar"; accountId?: string }) {
  const query = accountId ? `?conta=${encodeURIComponent(accountId)}` : "";
  return (
    <SectionTabs
      label="Extrato"
      tabs={[
        { href: `/financeiro/extrato/conciliar${query}`, label: "Conciliar", active: current === "conciliar" },
        { href: `/financeiro/extrato/importar${query}`, label: "Importar", active: current === "importar" },
      ]}
    />
  );
}

export type FeeTab = "controle" | "devedores";

/** Área de Mensalidades: o controle do ano e as anotações de dívidas. */
export function FeeTabs({ current, member }: { current: FeeTab; member: FinanceViewer }) {
  if (!member.can("mensalidades:ver") || !member.can("dividas:ver")) return null;
  return (
    <SectionTabs
      label="Mensalidades"
      tabs={[
        { href: "/financeiro/mensalidades/controle", label: "Controle", active: current === "controle" },
        { href: "/financeiro/mensalidades/devedores", label: "Devedores", active: current === "devedores" },
      ]}
    />
  );
}

/** Caminho das telas de Mensalidades: Início › Mensalidades › Controle/Devedores. */
export function feeCrumbs(current: FeeTab): Crumb[] {
  return [
    { label: "Mensalidades", href: "/financeiro/mensalidades" },
    { label: current === "controle" ? "Controle" : "Devedores" },
  ];
}

export type { SettingsTab };

export const SETTINGS_LABELS: Record<SettingsTab, string> = {
  contas: "Contas",
  rubricas: "Rubricas",
  formas: "Formas de pagamento",
  perfis: "Perfis de leitura",
  mensalidades: "Mensalidades",
  comprovantes: "Comprovantes",
  site: "Site",
  historico: "Histórico",
};

/** Caminho das telas de Configurações: Início › Configurações › aba. */
export function settingsCrumbs(current: SettingsTab): Crumb[] {
  return [{ label: "Configurações", href: "/financeiro/configuracoes" }, { label: SETTINGS_LABELS[current] }];
}

/** Caminho das telas do Extrato: Início › Extrato › Conciliar/Importar. */
export function extratoCrumbs(current: "conciliar" | "importar"): Crumb[] {
  return [
    { label: "Extrato", href: "/financeiro/extrato/conciliar" },
    { label: current === "conciliar" ? "Conciliar" : "Importar" },
  ];
}

/** Configurações: só as abas que a pessoa pode mudar. Associados e seções são do módulo Associados. */
export function SettingsTabs({ current, member }: { current: SettingsTab; member: FinanceViewer }) {
  const tabs: Tab[] = permittedSettings(member).map((tab) => ({
    href: `/financeiro/configuracoes/${tab}`,
    label: SETTINGS_LABELS[tab],
    active: tab === current,
  }));
  return <SectionTabs label="Configurações" tabs={tabs} />;
}

/**
 * Corpo das telas: o mesmo contêiner (largura total, margens de 16px) em todas, alinhado ao header,
 * para não haver saltos de largura ao navegar. O conteúdo pode não ocupar tudo.
 */
export const PAGE_BODY = "geas-page geas-page--full";

/**
 * Larguras do corpo: `full` (padrão, fluida) para listas largas como Lançamentos e Extrato;
 * `narrow` (centralizada, até 72rem + margens) para cadastros e telas que não ganham com mais largura.
 * O cabeçalho acompanha o corpo, então todas as abas de uma área usam a mesma largura (sem saltos).
 * Numa área larga com uma aba estreita (Extrato › Importar), o cabeçalho fica largo e só o conteúdo
 * estreita, com `NARROW_CONTENT`, alinhado à esquerda com o título (não centralizado).
 */
export const NARROW_CONTENT = "w-full max-w-6xl";
