import type { Permission } from "@/lib/permissions";

/** Quem vê a tela, pelo que pode (`Member.can`). Puro; as mesmas regras valem no banco (docs/permissoes.md). */
export type AssociatesViewer = { can: (permission: Permission) => boolean };

/** Vê pessoas na lista: todas, ou só os jovens das seções em que é escotista (`ver-minha-secao`). */
export const canListAssociates = ({ can }: AssociatesViewer) =>
  can("associados:ver-lista") || can("associados:ver-minha-secao");

/** Vê alguma ficha: todas, ou as da própria seção. Qual delas, o banco diz (`hasRecord`). */
export const canSeeRecords = ({ can }: AssociatesViewer) =>
  can("associados:ver-fichas") || can("associados:ver-minha-secao");

/** A linha veio com a ficha? Sem ela, `associate_profile_rows` deixa nascimento, observações e revisão em branco. */
export const hasRecord = (associate: { review_status?: string | null }) => associate.review_status != null;

/** Nome da lista: quem só vê a própria seção não abre a de todos. */
export const associatesListLabel = ({ can }: AssociatesViewer) =>
  can("associados:ver-lista") ? "Associados" : "Minha seção";

export type AssociatesSection = "lista" | "vida-escoteira" | "frequencia" | "formacao" | "controle";

/** Itens do menu do Associados que a pessoa abre. */
export function associatesSections(viewer: AssociatesViewer) {
  const { can } = viewer;
  const items: { section: AssociatesSection; label: string; href: string; shown: boolean }[] = [
    {
      section: "lista",
      label: associatesListLabel(viewer),
      href: "/associados",
      shown: canListAssociates(viewer),
    },
    {
      section: "vida-escoteira",
      label: "Vida escoteira",
      href: "/associados/vida-escoteira",
      shown: canSeeRecords(viewer),
    },
    { section: "frequencia", label: "Frequência", href: "/associados/frequencia", shown: can("frequencia:ver") },
    { section: "formacao", label: "Formação", href: "/associados/formacao", shown: can("formacao:ver") },
    { section: "controle", label: "Controle de dados", href: "/associados/controle", shown: can("controle:ver") },
  ];
  return items.filter((item) => item.shown).map(({ section, label, href }) => ({ section, label, href }));
}

export type SettingsTab = "secoes" | "itens" | "frequencia" | "site" | "excluidos" | "historico";

export const SETTINGS_LABELS: Record<SettingsTab, string> = {
  secoes: "Seções e equipes",
  itens: "Itens de controle",
  frequencia: "Frequência",
  site: "Site",
  excluidos: "Excluídos",
  historico: "Histórico",
};

/** Abas das Configurações que a pessoa abre; vazio = sem a engrenagem. */
export function permittedSettings({ can }: AssociatesViewer): SettingsTab[] {
  return [
    can("associados:configurar") && "secoes",
    can("controle:configurar") && "itens",
    can("frequencia:configurar") && "frequencia",
    can("site:publicar-contagem") && "site",
    can("associados:excluir") && "excluidos",
    canReadAssociatesHistory({ can }) && "historico",
  ].filter((tab): tab is SettingsTab => !!tab);
}

/** Histórico do módulo (`can_read_audit`). Só saem os eventos dos dados que a pessoa vê (ficha, controle, frequência…). */
export const canReadAssociatesHistory = (viewer: AssociatesViewer) =>
  viewer.can("historico:ver") && associatesSections(viewer).length > 0;

/** Primeira tela do Associados para a pessoa (nula = não vê nada dele). */
export function associatesHref(viewer: AssociatesViewer): string | null {
  const [tab] = permittedSettings(viewer);
  return associatesSections(viewer)[0]?.href ?? (tab ? `/associados/configuracoes/${tab}` : null);
}

/** Vê alguma coisa do Associados: o módulo aparece no menu. */
export const canOpenAssociates = (viewer: AssociatesViewer) => associatesHref(viewer) !== null;

/** Planilhas do Associados (`can_import_associates`): gravam tudo já revisado. */
export const canImportAssociates = ({ can }: AssociatesViewer) =>
  can("associados:revisar-cadastro") &&
  can("associados:movimentar") &&
  can("associados:configurar") &&
  can("associados:editar-vida-escoteira") &&
  can("controle:editar") &&
  can("controle:configurar") &&
  can("frequencia:lancar") &&
  can("frequencia:configurar");

/** "Baixar dados atuais": os arquivos trazem ficha, controle e frequência, então pedem ver as três coisas. */
export const canExportAssociates = ({ can }: AssociatesViewer) =>
  can("associados:ver-fichas") && can("controle:ver") && can("frequencia:ver");

/** Desligar várias pessoas de uma vez (`associates_bulk_edit`). */
export const canLeaveMany = ({ can }: AssociatesViewer) =>
  can("associados:movimentar") && can("associados:revisar-cadastro");

/** Assistente de desligamento: quem desliga, e quem só remove os acessos de quem já saiu. */
export const canOpenLeaving = ({ can }: AssociatesViewer) =>
  can("associados:movimentar") || (can("associados:ver-fichas") && can("controle:editar"));

/** Padronizar uma coluna do controle (`control_status_standardize` grava pelas mesmas funções da célula). */
export const canStandardizeControls = ({ can }: AssociatesViewer) =>
  can("controle:configurar") && can("controle:editar");

/** Revisar a renovação do registro muda a validade e o ano-base no controle (`registration_renewal_review`). */
export const canReviewRenewal = ({ can }: AssociatesViewer) =>
  can("associados:revisar-cadastro") && can("controle:editar");
