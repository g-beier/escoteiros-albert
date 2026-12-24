import type { CategoryItem, CategoryKind } from "@/lib/finance/categories";
import { buildRealizedModel, type RealizedModel, type RealizedSum } from "./realized";

/**
 * Realizado publicado no site (página Transparência do institucional), servido por GET /publico/transparencia.
 * Só rubricas e valores agregados: nada de histórico, descrição de rateio ou associado.
 * Mudou o formato? Suba `version` e atualize apps/institucional/src/utils/financial-reports.ts.
 */
export type TransparencyReport = {
  version: 1;
  year: number;
  /** Último dia publicado: 31/12 nos anos inteiros, o fim do último mês publicado no ano em andamento. */
  periodEnd: string;
  /** Mesma ordem e hierarquia da tela/planilha do Realizado; centavos por mês, despesas positivas. */
  rows: { code: string | null; name: string; kind: CategoryKind; depth: number; months: number[] }[];
};

/** O que `public_finance` devolve: as contas até `until`, já somadas por rubrica e mês. */
export type PublicFinance = { until: string; categories: CategoryItem[]; sums: (RealizedSum & { year: number })[] };

/** Linha extra para o valor lançado direto numa rubrica que tem filhas: sem ela, o grupo não fecha com a soma das filhas. */
export const UNDETAILED = "Sem rubrica detalhada";

/** Relatório de um ano até `until` (fim de um mês). Rubrica sem nenhum valor no ano fica de fora. */
export function buildTransparencyReport(model: RealizedModel, until: string): TransparencyReport {
  const yearEnd = `${model.year}-12-31`;
  const rows: TransparencyReport["rows"] = [];
  const used = (i: number): boolean => {
    const row = model.rows[i];
    return row.own.some((v) => v !== 0) || row.children.some(used);
  };
  const walk = (i: number) => {
    const row = model.rows[i];
    if (row.depth > 0 && !used(i)) return;
    rows.push({ code: row.code, name: row.name, kind: row.kind, depth: row.depth, months: row.total });
    row.children.forEach(walk);
    if (row.children.some(used) && row.own.some((v) => v !== 0)) {
      rows.push({ code: null, name: UNDETAILED, kind: row.kind, depth: row.depth + 1, months: row.own });
    }
  };
  for (const kind of ["receita", "despesa"] as const) if (model.roots[kind] !== undefined) walk(model.roots[kind]!);
  return { version: 1, year: model.year, periodEnd: until < yearEnd ? until : yearEnd, rows };
}

/** Um relatório por ano com lançamentos publicados, do mais recente ao mais antigo. */
export function transparencyReports({ until, categories, sums }: PublicFinance): TransparencyReport[] {
  const years = [...new Set(sums.map((s) => s.year))].sort((a, b) => b - a);
  return years.map((year) =>
    buildTransparencyReport(
      buildRealizedModel(
        categories,
        sums.filter((s) => s.year === year),
        year,
      ),
      until,
    ),
  );
}

/** Fins de mês que podem ser publicados: do primeiro lançamento ao mês anterior a `today`, do mais recente ao mais antigo. */
export function publishableMonths(first: string | undefined, today: string): string[] {
  if (!first) return [];
  const months: string[] = [];
  let [year, month] = first.split("-").map(Number);
  for (;;) {
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    if (end >= `${today.slice(0, 7)}-01`) break;
    months.push(end);
    if (++month > 12) [year, month] = [year + 1, 1];
  }
  return months.reverse();
}
