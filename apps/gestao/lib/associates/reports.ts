// Relatórios em PDF do Associados (/associados/relatorios): catálogo, rodapé e cores. Puro; o layout comum (A4,
// cabeçalho, rodapé, blocos) fica em components/reports/ e a geração em lib/server/reports.ts.

import { FILL_COLOR_HEX, NO_COLOR, PERSON_COLOR_HEX } from "@geas/ui/lib/fill-colors";
import { MONTHS_SHORT } from "@/lib/format";
import type { Permission } from "@/lib/permissions";
import { isFunctionActive, type AssociateFunction, type FunctionKind } from "./controls";
import type { ScoutBranch } from "./model";

export type ReportInfo = {
  /** Na URL: /associados/relatorios/<slug>. */
  slug: string;
  /** Número do documento do grupo ("10", "13", "14a"…); sem número = documento interno. */
  number: string | null;
  title: string;
  description: string;
  /** Bloco no diálogo de relatórios. */
  group: ReportGroup;
  /** Quem pode gerar. */
  permission: Permission;
};

/** Blocos do diálogo de relatórios, nesta ordem. */
export const REPORT_GROUPS = ["Cadastro", "Controle de dados", "Frequência", "Formação"] as const;
export type ReportGroup = (typeof REPORT_GROUPS)[number];

/** Relatórios disponíveis. */
export const REPORTS: ReportInfo[] = [
  {
    slug: "doc-10",
    group: "Cadastro",
    permission: "associados:ver-fichas",
    number: "10",
    title: "Lista simples de efetivo",
    description:
      "Efetivo ativo por seção (definitivos e provisórios), diretoria, demais adultos e totais; depois, os familiares de cada jovem.",
  },
  {
    slug: "doc-13",
    group: "Cadastro",
    permission: "associados:ver-fichas",
    number: "13",
    title: "Controle de idade dos jovens",
    description: "Jovens de cada seção por ordem de idade, com o período de transição de ramo.",
  },
  {
    slug: "doc-14a",
    group: "Cadastro",
    permission: "associados:ver-fichas",
    number: "14a",
    title: "Datas de promessa",
    description: "Datas de promessa dos associados, organizadas por mês.",
  },
  {
    slug: "doc-14b",
    group: "Cadastro",
    permission: "associados:ver-fichas",
    number: "14b",
    title: "Vida escoteira",
    description: "Contagem dos anos de atividade para a entrega das estrelas.",
  },
  {
    slug: "doc-22",
    group: "Controle de dados",
    permission: "controle:ver",
    number: "22",
    title: "Controle de dados",
    description: "Controle do fluxo de dados pessoais dos associados do grupo.",
  },
  {
    slug: "pendencias",
    group: "Controle de dados",
    permission: "controle:ver",
    number: null,
    title: "Relatório de pendências",
    description:
      "Só quem tem item pendente, com espaço para marcar à mão o que resolver. Jovens (com familiares) por seção, adultos por função.",
  },
  {
    slug: "frequencia-jovens",
    group: "Frequência",
    permission: "frequencia:ver",
    number: "12",
    title: "Controle de frequência dos jovens",
    description: "Controle de frequência nos sábados de atividade previstos.",
  },
  {
    slug: "frequencia-adultos",
    group: "Frequência",
    permission: "frequencia:ver",
    number: "45",
    title: "Controle de frequência de adultos",
    description: "Controle de frequência dos adultos, nos termos do Regulamento de Grupo.",
  },
  {
    slug: "doc-19",
    group: "Formação",
    permission: "formacao:ver",
    number: "19",
    title: "Plano de formação de adultos",
    description:
      "Situação formativa e necessidades por APF, previsão de cursos e ações do ano e investimento, com o custeio.",
  },
];

/** Relatórios que a pessoa pode gerar (slugs), para o diálogo. */
export const permittedReports = ({ can }: { can: (permission: Permission) => boolean }) =>
  REPORTS.filter((report) => can(report.permission)).map((report) => report.slug);

export const reportBySlug = (slug: string) => REPORTS.find((report) => report.slug === slug) ?? null;

/** Nome no rodapé: "Documento 10 - Lista simples de efetivo" (sem número, só o título). */
export const reportFooterName = (report: Pick<ReportInfo, "number" | "title">) =>
  report.number === null ? report.title : `Documento ${report.number} - ${report.title}`;

/** Data da emissão no rodapé: mês abreviado e ano com dois dígitos ("nov./26", "maio/26"). */
export function updatedLabel(iso: string) {
  return `${MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]}/${iso.slice(2, 4)}`;
}

const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Arquivo: "doc-10-lista-simples-de-efetivo-2026-11-20.pdf". */
export const reportFilename = (report: Pick<ReportInfo, "number" | "title">, issuedOn: string) =>
  `${slugify(report.number === null ? report.title : `doc ${report.number} ${report.title}`)}-${issuedOn}.pdf`;

/** Divide uma lista em duas metades pelo peso (linhas de cada grupo), mantendo a ordem; a esquerda fica com a sobra. */
export function splitInTwo<T>(items: T[], weight: (item: T) => number = () => 1): [T[], T[]] {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  let acc = 0;
  let cut = items.length;
  for (let i = 0; i < items.length; i += 1) {
    if (acc >= total / 2) {
      cut = i;
      break;
    }
    acc += weight(items[i]);
  }
  return [items.slice(0, cut), items.slice(cut)];
}

// Cores (tons em packages/ui/src/lib/fill-colors.ts) ------------------------------------------------------------

/** Cor de cada ramo de jovens; o adulto vai pela função. */
export const BRANCH_COLORS: Record<Exclude<ScoutBranch, "adulto">, string> = {
  filhote: FILL_COLOR_HEX.laranja,
  lobinho: FILL_COLOR_HEX.amarelo,
  escoteiro: FILL_COLOR_HEX.verde,
  senior: FILL_COLOR_HEX.grena,
  pioneiro: FILL_COLOR_HEX.vermelho,
};

/** Cor das funções de adulto, menos escotista (que leva a cor do ramo da seção); `dirigente` = nomeado. */
export const ROLE_COLORS: Record<Exclude<FunctionKind, "escotista">, string> = {
  dirigente: FILL_COLOR_HEX.azul,
  honorifico: FILL_COLOR_HEX.lilas,
  colaborador: FILL_COLOR_HEX.areia,
  contribuinte: FILL_COLOR_HEX.areia,
  comissao_fiscal: PERSON_COLOR_HEX.azulClaro,
};
/** Diretor eleito. */
export const ELECTED_COLOR: string = PERSON_COLOR_HEX.azulForte;

/** Faixa de título (cinza) e linhas do cabeçalho (roxo). */
export const BAND_GRAY: string = FILL_COLOR_HEX.cinza;
export const RULE_PURPLE = "#7B6CD9";
export { NO_COLOR };

/** Ordem de prioridade quando o adulto tem várias funções. */
const ROLE_ORDER: Exclude<FunctionKind, "escotista">[] = [
  "dirigente",
  "comissao_fiscal",
  "honorifico",
  "colaborador",
  "contribuinte",
];

/**
 * Cor da pessoa, a mesma nas telas e nos relatórios: jovem = cor do ramo; adulto = escotista com a cor do ramo da seção
 * (`scouterBranch`), senão a da função na ordem de `ROLE_ORDER` (diretor eleito em azul mais forte); sem função, sem cor.
 */
export function personColor({
  branch,
  functions,
  scouterBranch,
  elected,
}: {
  branch: ScoutBranch;
  functions?: Iterable<FunctionKind>;
  scouterBranch?: ScoutBranch | null;
  /** Diretor eleito. */
  elected?: boolean;
}): string {
  if (branch !== "adulto") return BRANCH_COLORS[branch];
  if (scouterBranch && scouterBranch !== "adulto") return BRANCH_COLORS[scouterBranch];
  const kinds = new Set(functions ?? []);
  const role = ROLE_ORDER.find((kind) => kinds.has(kind));
  if (role === "dirigente" && elected) return ELECTED_COLOR;
  return role ? ROLE_COLORS[role] : NO_COLOR;
}

/**
 * `personColor` de cada associado pelas funções ativas em `on`. `sectionBranch`: ramo da seção, se não vier na função.
 * `singleBoard`: um azul só para diretor eleito, nomeado e comissão fiscal (Doc 14a).
 */
export function personColors(
  functions: AssociateFunction[],
  on: string,
  sectionBranch?: ReadonlyMap<string, ScoutBranch>,
  { singleBoard = false }: { singleBoard?: boolean } = {},
): (associate: { id: string; branch: ScoutBranch }) => string {
  const byAssociate = Map.groupBy(
    functions.filter((fn) => isFunctionActive(fn, on)),
    (fn) => fn.associate_id,
  );
  return ({ id, branch }) => {
    const own = byAssociate.get(id) ?? [];
    const scouterBranch = own
      .filter((fn) => fn.kind === "escotista")
      .map((fn) => fn.section_branch ?? (fn.section_id ? sectionBranch?.get(fn.section_id) : null))
      .find(Boolean);
    return personColor({
      branch,
      functions: own.map((fn) => (singleBoard && fn.kind === "comissao_fiscal" ? "dirigente" : fn.kind)),
      scouterBranch,
      elected: !singleBoard && own.some((fn) => fn.kind === "dirigente" && fn.elected),
    });
  };
}

/** Legenda das cores, na ordem das planilhas. `filhotes`: inclui o Filhote (interruptor `FILHOTES_ENABLED`). */
export function colorLegend(filhotes: boolean): { label: string; color: string }[] {
  return [
    ...(filhotes ? [{ label: "Filhote", color: BRANCH_COLORS.filhote }] : []),
    { label: "Lobinho", color: BRANCH_COLORS.lobinho },
    { label: "Escoteiro", color: BRANCH_COLORS.escoteiro },
    { label: "Sênior", color: BRANCH_COLORS.senior },
    { label: "Pioneiro", color: BRANCH_COLORS.pioneiro },
    { label: "Diretor eleito", color: ELECTED_COLOR },
    { label: "Diretor nomeado", color: ROLE_COLORS.dirigente },
    { label: "Comissão Fiscal", color: ROLE_COLORS.comissao_fiscal },
    { label: "Honorífico", color: ROLE_COLORS.honorifico },
    { label: "Outros (colaborador, contribuinte)", color: ROLE_COLORS.colaborador },
  ];
}
