import type { Permission } from "@/lib/permissions";

/** Quem vê a tela, pelo que pode (`Member.can`). Puro; as mesmas regras valem no banco (docs/permissoes.md). */
export type FinanceViewer = { can: (permission: Permission) => boolean };

/** Vê alguma coisa do Financeiro (`can_open_finance`): o módulo aparece no menu. */
export const canOpenFinance = ({ can }: FinanceViewer) =>
  can("financeiro:ver-resumo") ||
  can("mensalidades:ver") ||
  can("mensalidades:configurar") ||
  can("dividas:ver") ||
  can("site:publicar-contas");

export type FinanceSection = "resumo" | "lancamentos" | "extrato" | "mensalidades" | "comprovantes";

/** Itens do menu do Financeiro que a pessoa abre, cada um na primeira tela permitida. */
export function financeSections({ can }: FinanceViewer): { section: FinanceSection; label: string; href: string }[] {
  const items: { section: FinanceSection; label: string; href: string | false }[] = [
    { section: "resumo", label: "Resumo", href: can("financeiro:ver-resumo") && "/financeiro" },
    {
      section: "lancamentos",
      label: can("financeiro:ver-lancamentos") ? "Lançamentos" : "Realizado",
      href: can("financeiro:ver-lancamentos")
        ? "/financeiro/lancamentos/movimentacoes"
        : can("financeiro:ver-resumo") && "/financeiro/lancamentos/realizado",
    },
    { section: "extrato", label: "Extrato", href: can("extrato:conciliar") && "/financeiro/extrato/conciliar" },
    {
      section: "mensalidades",
      label: can("mensalidades:ver") ? "Mensalidades" : "Devedores",
      href: can("mensalidades:ver")
        ? "/financeiro/mensalidades/controle"
        : can("dividas:ver") && "/financeiro/mensalidades/devedores",
    },
    { section: "comprovantes", label: "Comprovantes", href: can("recibos:ver") && "/financeiro/comprovantes" },
  ];
  return items.flatMap(({ section, label, href }) => (href ? [{ section, label, href }] : []));
}

export type SettingsTab =
  "contas" | "rubricas" | "formas" | "perfis" | "mensalidades" | "comprovantes" | "site" | "historico";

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

/** Abas das Configurações que a pessoa abre; vazio = sem a engrenagem. */
export function permittedSettings({ can }: FinanceViewer): SettingsTab[] {
  const configures = can("financeiro:configurar");
  return [
    configures && "contas",
    configures && "rubricas",
    configures && "formas",
    can("extrato:conciliar") && "perfis",
    can("mensalidades:configurar") && "mensalidades",
    (can("recibos:configurar") || can("recibos:emitir")) && "comprovantes",
    can("site:publicar-contas") && "site",
    canReadFinanceHistory({ can }) && "historico",
  ].filter((tab): tab is SettingsTab => !!tab);
}

/** Vê de quem é cada mensalidade; sem isto, a grade vem com "Associado 3" no lugar do nome (`fee_year_data`). */
export const canSeeFeeNames = ({ can }: FinanceViewer) => can("mensalidades:ver") && can("dividas:ver-nomes");

/** Histórico do módulo (`can_read_audit`). Cada evento sai conforme o que a pessoa vê: inteiro, sem nome ou não sai. */
export const canReadFinanceHistory = ({ can }: FinanceViewer) =>
  can("historico:ver") && (can("financeiro:ver-lancamentos") || can("mensalidades:ver") || can("dividas:ver"));

/** Primeira tela do Financeiro para a pessoa (nula = não vê nada dele). */
export const financeHref = (viewer: FinanceViewer): string | null =>
  financeSections(viewer)[0]?.href ??
  (permittedSettings(viewer)[0] ? `/financeiro/configuracoes/${permittedSettings(viewer)[0]}` : null);

/** Anotar dívida nova (`can_create_debts`): quem mexe nas dívidas, ou quem lança e vê os nomes. */
export const canCreateDebts = ({ can }: FinanceViewer) =>
  can("dividas:editar") || (can("financeiro:lancar") && can("dividas:ver-nomes"));

/** Receber uma dívida é lançar um pagamento ligado a ela. */
export const canReceiveDebts = ({ can }: FinanceViewer) => can("financeiro:lancar") && can("dividas:ver-nomes");

/** Planilhas do Financeiro (`can_import_finance`): gravam tudo já revisado. */
export const canImportFinance = ({ can }: FinanceViewer) =>
  can("financeiro:editar-em-lote") &&
  can("financeiro:configurar") &&
  can("mensalidades:editar") &&
  can("mensalidades:configurar") &&
  can("dividas:editar");

/** "Baixar dados atuais": os arquivos trazem quem paga e quem deve, então pedem ver as duas coisas. */
export const canExportFinance = ({ can }: FinanceViewer) =>
  can("financeiro:ver-lancamentos") && can("mensalidades:ver") && can("dividas:ver-nomes");
