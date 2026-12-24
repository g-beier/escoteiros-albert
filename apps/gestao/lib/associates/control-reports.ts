// Relatórios do controle de dados (/associados/controle): Doc 22 (a matriz pessoa × item inteira, A4 paisagem) e o
// Relatório de pendências (por pessoa, só quem tem algo a fazer). Mesmas linhas da tela (`controlBlocks`), mesma
// regra de pendência (`isPending`) e as mesmas diretorias ocultas (`?ocultar=`). Duas partes: Jovens (cada jovem com
// os seus familiares logo abaixo; o familiar compartilhado uma vez só, sob o jovem "casa"), por seção; e
// Adultos, por função (escotista, depois diretor, depois comissão fiscal, depois outras funções, depois sem função). Puro; os PDFs ficam em
// components/associates/reports/.

import { controlBlocks } from "./control-rows";
import {
  activeFunctionKinds,
  cellStatusLabel,
  cellValue,
  directorateLabels,
  isPending,
  MATRIX_AUDIENCES,
  matrixCell,
  matrixGroups,
  relativesOnce,
  statusMap,
  statusShortLabels,
  statusTone,
  type AssociateFunction,
  type CellStatus,
  type ControlItem,
  type ControlStatusRow,
  type Directorate,
  type FunctionKind,
  type MatrixAudience,
  type MatrixBlock,
  type MatrixPerson,
  type StatusTone,
} from "./controls";
import { reportSections } from "./doc10";
import { NO_COLOR } from "./reports";
import type { AssociateProfile, ScoutBranch, SectionItem } from "./model";
import type { RelativeLink } from "./relatives";

export type ControlReportInput = {
  associates: AssociateProfile[];
  functions: AssociateFunction[];
  sections: SectionItem[];
  links: RelativeLink[];
  items: ControlItem[];
  statuses: ControlStatusRow[];
  /** Diretorias ocultas (`?ocultar=`). */
  hidden?: readonly Directorate[];
  today: string;
};

/** Título de cada parte. */
export const PART_TITLES: Record<MatrixAudience, string> = { jovem: "Jovens e familiares", adulto: "Adultos" };

/** Grupo de adultos (pela função mais importante que a pessoa tem hoje). */
export type AdultGroup = "escotista" | "dirigente" | "comissao_fiscal" | "outras" | "sem_funcao";
export const ADULT_GROUPS: AdultGroup[] = ["escotista", "dirigente", "comissao_fiscal", "outras", "sem_funcao"];
export const adultGroupLabels: Record<AdultGroup, string> = {
  escotista: "Escotistas",
  dirigente: "Diretores",
  comissao_fiscal: "Comissão Fiscal",
  outras: "Outras funções",
  sem_funcao: "Sem função",
};
export function adultGroup(kinds: ReadonlySet<FunctionKind> | undefined): AdultGroup {
  if (!kinds || kinds.size === 0) return "sem_funcao";
  if (kinds.has("escotista")) return "escotista";
  if (kinds.has("dirigente")) return "dirigente";
  if (kinds.has("comissao_fiscal")) return "comissao_fiscal";
  return "outras";
}

/** Bloco de um relatório: uma seção (jovens, `branch` = cor do ramo) ou um grupo de adultos. */
type Bucket = { key: string; title: string; branch: Exclude<ScoutBranch, "adulto"> | null; families: MatrixBlock[] };

type Prepared = {
  audience: MatrixAudience;
  items: ControlItem[];
  groups: { directorate: Directorate; items: ControlItem[] }[];
  buckets: Bucket[];
  /** Desligados (com familiares dos jovens desligados), para os itens "a remover". */
  inactive: MatrixBlock[];
};

/** As duas partes já agrupadas: as linhas da tela, sem desligados, com o familiar compartilhado uma vez só. */
function prepare(input: ControlReportInput): Prepared[] {
  const { associates, functions, sections, links, items: allItems, hidden = [], today } = input;
  const byId = new Map(associates.map((a) => [a.id, a]));
  const kinds = activeFunctionKinds(functions, today);
  return MATRIX_AUDIENCES.map((audience) => {
    const groups = matrixGroups(allItems, audience, hidden);
    const items = groups.flatMap((group) => group.items);
    const { blocks, homes } = controlBlocks({ associates, functions, links, audience, today });
    const families = relativesOnce(blocks, homes);
    const inactiveBlocks = controlBlocks({
      associates,
      functions,
      links,
      audience,
      today,
      include: (person) => !person.active,
    });
    // familiar ainda ligado a um jovem ativo já está na parte de cima
    const inactive = relativesOnce(inactiveBlocks.blocks, inactiveBlocks.homes).map((f) => ({
      ...f,
      relatives: f.relatives.filter((r) => !r.active),
    }));

    let buckets: Bucket[];
    if (audience === "jovem") {
      const youth = families.map((f) => byId.get(f.person.id)!);
      buckets = reportSections(sections, youth).map((section) => ({
        key: section.key,
        title: section.title,
        branch: section.branch,
        families: families.filter((f) => {
          const a = byId.get(f.person.id)!;
          return a.branch === section.branch && a.section_id === section.sectionId;
        }),
      }));
    } else {
      buckets = ADULT_GROUPS.map((group) => ({
        key: group,
        title: adultGroupLabels[group],
        branch: null,
        families: families.filter((f) => adultGroup(kinds.get(f.person.id)) === group),
      }));
    }
    return { audience, items, groups, buckets: buckets.filter((b) => b.families.length > 0), inactive };
  });
}

/** Detalhe da linha: funções do adulto, parentesco do familiar; o do jovem (a seção) já é o título do bloco. */
const detailOf = (person: MatrixPerson) =>
  person.relative || !person.audiences.includes("jovem") ? (person.detail ?? null) : null;

const barOf = (person: MatrixPerson) =>
  !person.audiences.includes("jovem") && person.color && person.color !== NO_COLOR ? { color: person.color } : {};

const isRed = (input: ControlReportInput) => {
  const red = new Set(input.associates.filter((a) => a.review_status === "para_revisar").map((a) => a.id));
  return (person: MatrixPerson) => !person.relative && red.has(person.id);
};

// Doc 22 – Controle de dados (matriz) -------------------------------------------------------------

/** Rótulo curto da célula no PDF (colunas estreitas). */
export const PDF_STATUS_LABELS: Record<CellStatus, string> = {
  ...statusShortLabels,
  a_verificar: "Verif.",
  a_remover: "Rem.",
  removido: "Remov.",
  sem_registro: "—",
};

export type Doc22Cell = {
  /** Vazio = fora do público do item (célula cinza). */
  text: string;
  tone: StatusTone;
  applies: boolean;
  pending: boolean;
};
export type Doc22Row = {
  id: string;
  name: string;
  detail: string | null;
  relative: boolean;
  red?: boolean;
  /** Barra ao lado do nome do adulto; o jovem já está sob a faixa do ramo. */
  color?: string;
  cells: Doc22Cell[];
};
export type Doc22Block = {
  key: string;
  title: string;
  branch: Exclude<ScoutBranch, "adulto"> | null;
  /** Cada família (o jovem e os seus familiares; o adulto sozinho) não se parte entre páginas. */
  families: Doc22Row[][];
};
export type Doc22Part = {
  audience: MatrixAudience;
  title: string;
  groups: { directorate: Directorate; label: string; items: { id: string; name: string }[] }[];
  blocks: Doc22Block[];
  /** Por coluna: ok entre as pessoas a quem o item se aplica. */
  totals: { ok: number; total: number }[];
  pending: number;
};
export type Doc22 = { parts: Doc22Part[] };

export function buildDoc22(input: ControlReportInput): Doc22 {
  const map = statusMap(input.statuses);
  const red = isRed(input);
  return {
    parts: prepare(input).map(({ audience, items, groups, buckets }): Doc22Part => {
      const totals = items.map(() => ({ ok: 0, total: 0 }));
      let pending = 0;
      const row = (person: MatrixPerson): Doc22Row => ({
        id: person.id,
        name: person.name,
        detail: detailOf(person),
        relative: !!person.relative,
        ...(red(person) ? { red: true } : {}),
        ...barOf(person),
        cells: items.map((item, index) => {
          const cell = matrixCell(person, item, map);
          if (!cell.applies) return { text: "", tone: "muted", applies: false, pending: false };
          const late = isPending(cell.status);
          totals[index].total += 1;
          if (cell.status === "ok") totals[index].ok += 1;
          if (late) pending += 1;
          return {
            text: cellValue(item, cell.row) ?? PDF_STATUS_LABELS[cell.status],
            tone: statusTone[cell.status],
            applies: true,
            pending: late,
          };
        }),
      });
      const blocks = buckets.map((bucket) => ({
        key: bucket.key,
        title: bucket.title,
        branch: bucket.branch,
        families: bucket.families.map((f) => [row(f.person), ...f.relatives.map(row)]),
      }));
      return {
        audience,
        title: PART_TITLES[audience],
        groups: groups.map((g) => ({
          directorate: g.directorate,
          label: directorateLabels[g.directorate],
          items: g.items.map((item) => ({ id: item.id, name: item.name })),
        })),
        blocks,
        totals,
        pending,
      };
    }),
  };
}

// Relatório de pendências (por pessoa) -------------------------------------------------------------

export type PendingPerson = {
  id: string;
  name: string;
  detail: string | null;
  relative: boolean;
  red?: boolean;
  /** Barra ao lado do nome do adulto; o jovem já está sob a faixa do ramo. */
  color?: string;
  /** Uma linha por pendência no PDF, cada uma com a sua célula de OK. */
  items: PendingItem[];
};
export type PendingBlock = {
  key: string;
  title: string;
  branch: Exclude<ScoutBranch, "adulto"> | null;
  /** Famílias com alguma pendência: o jovem (mesmo sem pendência própria) e só os familiares com pendência. */
  families: PendingPerson[][];
  /** Pessoas com pendência e total de pendências do bloco. */
  people: number;
  pending: number;
};
export type PendingPart = {
  audience: MatrixAudience;
  title: string;
  blocks: PendingBlock[];
  /** Desligados com itens "a remover" (tirar de canais e sistemas). */
  removals: PendingPerson[][];
  people: number;
  pending: number;
};
export type PendingReport = { parts: PendingPart[] };

/** Pendência: o item (com o valor, ano ou data, quando o item mostra um: "Validade do registro: 12/03/26") e a situação. */
export type PendingItem = { item: string; status: string };

/** Pendência de uma célula. */
export function pendingItem(item: ControlItem, row: ControlStatusRow | undefined, status: CellStatus): PendingItem {
  const value = cellValue(item, row);
  return { item: value ? `${item.name}: ${value}` : item.name, status: cellStatusLabel(status) };
}

export function buildPendingReport(input: ControlReportInput): PendingReport {
  const map = statusMap(input.statuses);
  const red = isRed(input);
  return {
    parts: prepare(input).map(({ audience, items, buckets, inactive }): PendingPart => {
      const person = (p: MatrixPerson, only?: CellStatus): PendingPerson => ({
        id: p.id,
        name: p.name,
        detail: detailOf(p),
        relative: !!p.relative,
        ...(red(p) ? { red: true } : {}),
        ...barOf(p),
        items: items.flatMap((item) => {
          const cell = matrixCell(p, item, map);
          const wanted = only ? cell.status === only : cell.applies && isPending(cell.status);
          return wanted ? [pendingItem(item, cell.row, cell.status)] : [];
        }),
      });
      const families = (list: MatrixBlock[], only?: CellStatus) =>
        list
          .map((f) => {
            const head = person(f.person, only);
            const relatives = f.relatives.map((r) => person(r, only)).filter((r) => r.items.length > 0);
            return head.items.length > 0 || relatives.length > 0 ? [head, ...relatives] : null;
          })
          .filter((f) => f !== null);
      const count = (list: PendingPerson[][]) => ({
        people: list.flat().filter((p) => p.items.length > 0).length,
        pending: list.flat().reduce((sum, p) => sum + p.items.length, 0),
      });
      const blocks = buckets
        .map((bucket) => {
          const list = families(bucket.families);
          return { key: bucket.key, title: bucket.title, branch: bucket.branch, families: list, ...count(list) };
        })
        .filter((block) => block.families.length > 0);
      const removals = families(inactive, "a_remover");
      const total = count([...blocks.flatMap((b) => b.families), ...removals]);
      return { audience, title: PART_TITLES[audience], blocks, removals, ...total };
    }),
  };
}
