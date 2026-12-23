// Relatórios em PDF do Associados (/associados/relatorios): catálogo, rodapé e cores. Puro; o layout comum (A4,
// cabeçalho, rodapé, blocos) fica em components/reports/ e a geração em lib/server/reports.ts.

import { MONTHS_SHORT } from "@/lib/format";
import type { FunctionKind } from "./controls";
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
};

/** Blocos do diálogo de relatórios, nesta ordem. */
export const REPORT_GROUPS = ["Cadastro", "Controle de dados", "Frequência", "Formação"] as const;
export type ReportGroup = (typeof REPORT_GROUPS)[number];

/** Relatórios disponíveis. */
export const REPORTS: ReportInfo[] = [
  {
    slug: "doc-10",
    group: "Cadastro",
    number: "10",
    title: "Lista simples de efetivo",
    description:
      "Efetivo ativo por seção (definitivos e provisórios), diretoria, demais adultos e totais; depois, os familiares de cada jovem.",
  },
  {
    slug: "doc-13",
    group: "Cadastro",
    number: "13",
    title: "Controle de idade dos jovens",
    description: "Jovens de cada seção por ordem de idade, com o período de transição de ramo.",
  },
  {
    slug: "doc-14a",
    group: "Cadastro",
    number: "14a",
    title: "Datas de promessa",
    description: "Datas de promessa dos associados, organizadas por mês.",
  },
  {
    slug: "doc-14b",
    group: "Cadastro",
    number: "14b",
    title: "Vida escoteira",
    description: "Contagem dos anos de atividade para a entrega das estrelas.",
  },
  {
    slug: "doc-22",
    group: "Controle de dados",
    number: "22",
    title: "Controle de dados",
    description: "Controle do fluxo de dados pessoais dos associados do grupo.",
  },
  {
    slug: "pendencias",
    group: "Controle de dados",
    number: null,
    title: "Relatório de pendências",
    description:
      "Só quem tem item pendente, com espaço para marcar à mão o que resolver. Jovens (com familiares) por seção, adultos por função.",
  },
  {
    slug: "frequencia-jovens",
    group: "Frequência",
    number: "12",
    title: "Controle de frequência dos jovens",
    description: "Controle de frequência nos sábados de atividade previstos.",
  },
  {
    slug: "frequencia-adultos",
    group: "Frequência",
    number: "45",
    title: "Controle de frequência de adultos",
    description: "Controle de frequência dos adultos, nos termos do Regulamento de Grupo.",
  },
  {
    slug: "doc-19",
    group: "Formação",
    number: "19",
    title: "Plano de formação de adultos",
    description:
      "Situação formativa e necessidades por APF, previsão de cursos e ações do ano e investimento, com o custeio.",
  },
];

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

// Cores (tons das planilhas do grupo) ------------------------------------------------------------

/** Cor de cada ramo de jovens; o adulto vai pela função. Filhote: provisória, até o ramo existir no grupo. */
export const BRANCH_COLORS: Record<Exclude<ScoutBranch, "adulto">, string> = {
  filhote: "#E5E5E5",
  lobinho: "#FFFC9E",
  escoteiro: "#8EE08B",
  senior: "#D9A0B7",
  pioneiro: "#FF8B8B",
};

/** Cor das funções de adulto, menos escotista (que leva a cor do ramo da seção). */
export const ROLE_COLORS: Record<Exclude<FunctionKind, "escotista">, string> = {
  dirigente: "#93C6FB",
  honorifico: "#FFCC99",
  colaborador: "#FFCC99",
  contribuinte: "#FFCC99",
  comissao_fiscal: "#FFCC99",
};

/** Faixa de título (cinza) e linhas do cabeçalho (roxo). */
export const BAND_GRAY = "#DCDCDC";
export const RULE_PURPLE = "#7B6CD9";
export const NO_COLOR = "#FFFFFF";

/** Ordem de prioridade quando o adulto tem várias funções. */
const ROLE_ORDER: Exclude<FunctionKind, "escotista">[] = [
  "dirigente",
  "comissao_fiscal",
  "honorifico",
  "colaborador",
  "contribuinte",
];

/**
 * Cor da pessoa nos relatórios: jovem = cor do ramo; adulto = escotista com a cor do ramo da seção (`scouterBranch`),
 * senão diretor (azul), senão comissão fiscal ou honorífico (laranja); sem função, sem cor.
 */
export function personColor({
  branch,
  functions,
  scouterBranch,
}: {
  branch: ScoutBranch;
  functions?: Iterable<FunctionKind>;
  scouterBranch?: ScoutBranch | null;
}): string {
  if (branch !== "adulto") return BRANCH_COLORS[branch];
  if (scouterBranch && scouterBranch !== "adulto") return BRANCH_COLORS[scouterBranch];
  const kinds = new Set(functions ?? []);
  const role = ROLE_ORDER.find((kind) => kinds.has(kind));
  return role ? ROLE_COLORS[role] : NO_COLOR;
}

/** Legenda das cores, na ordem das planilhas. `filhotes`: inclui o Filhote (interruptor `FILHOTES_ENABLED`). */
export function colorLegend(filhotes: boolean): { label: string; color: string }[] {
  return [
    ...(filhotes ? [{ label: "Filhote", color: BRANCH_COLORS.filhote }] : []),
    { label: "Lobinho", color: BRANCH_COLORS.lobinho },
    { label: "Escoteiro", color: BRANCH_COLORS.escoteiro },
    { label: "Sênior", color: BRANCH_COLORS.senior },
    { label: "Pioneiro", color: BRANCH_COLORS.pioneiro },
    { label: "Diretor", color: ROLE_COLORS.dirigente },
    { label: "Outros (honorífico, colaborador, contribuinte, comissão fiscal)", color: ROLE_COLORS.honorifico },
  ];
}
