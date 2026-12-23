/**
 * Contas publicadas pelo Gestão (GET /publico/transparencia): um relatório por ano, do mais recente ao mais antigo.
 * Formato definido em apps/gestao/lib/finance/export/transparency.ts (mantenha os dois em sincronia).
 */
export type FinancialReportRow = {
  code: string | null;
  name: string;
  kind: 'receita' | 'despesa';
  depth: number;
  /** Centavos por mês; despesas positivas. */
  months: number[];
};
export type FinancialReport = { version: 1; year: number; periodEnd: string; rows: FinancialReportRow[] };

/** Confere o formato: uma versão que esta página não conhece vale como "sem contas" (mostra a planilha). */
export function isFinancialReport(value: unknown): value is FinancialReport {
  const r = value as FinancialReport | null;
  return (
    r?.version === 1 &&
    Number.isInteger(r.year) &&
    /^\d{4}-\d{2}-\d{2}$/.test(r.periodEnd) &&
    Array.isArray(r.rows) &&
    r.rows.length > 0 &&
    r.rows.every(
      (row) =>
        typeof row.name === 'string' &&
        (row.kind === 'receita' || row.kind === 'despesa') &&
        Number.isInteger(row.depth) &&
        Array.isArray(row.months) &&
        row.months.length === 12 &&
        row.months.every(Number.isInteger)
    )
  );
}

/** Planilha publicada no Google Sheets: aparece enquanto o Gestão não publica as contas ou está fora do ar. */
export const PLANILHA_REALIZADO_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQaCuKIEqC0uPjxQFTmpWA6k0CT2qwuQesnGmcudaxE167Y5UyurJLMfaUGf6AfmE4TdbwNRP6Xksfh/pubhtml?gid=1711792376&single=true&widget=false&headers=false&chrome=false';

export const sumMonths = (months: number[]) => months.reduce((a, b) => a + b, 0);

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatCents = (cents: number) => brl.format(cents / 100);

/** "12/11/2026" a partir de "2026-11-12". */
export const formatDateBR = (iso: string) => iso.split('-').reverse().join('/');

const reais = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Valor sem "R$", para a grade (a unidade vai na legenda); negativo com o sinal de menos tipográfico. */
export const formatPlain = (cents: number) => (cents < 0 ? '−' : '') + reais.format(Math.abs(cents) / 100);
/** "+R$ 1.234,00" / "−R$ 906,00": resultado, em que o sinal é a informação. */
export const formatSigned = (cents: number) => (cents > 0 ? '+' : cents < 0 ? '−' : '') + formatCents(Math.abs(cents));

/** Quantos meses o relatório cobre (até o mês de `periodEnd`): os seguintes ainda não têm lançamentos. */
export const monthsCovered = (report: FinancialReport) =>
  Number(report.periodEnd.slice(0, 4)) > report.year ? 12 : Number(report.periodEnd.slice(5, 7));

/** Total de receitas ou despesas (linha raiz) nos primeiros `months` meses. */
export const rootTotal = (report: FinancialReport, kind: 'receita' | 'despesa', months = 12) =>
  sumMonths((report.rows.find((r) => r.depth === 0 && r.kind === kind)?.months ?? []).slice(0, months));

/** Grupos de primeiro nível de um lado, do maior para o menor, com a participação no total do lado. */
export function groupShares(report: FinancialReport, kind: 'receita' | 'despesa') {
  const groups = report.rows
    .filter((r) => r.depth === 1 && r.kind === kind)
    .map((r) => ({ name: r.name, cents: sumMonths(r.months) }))
    .filter((g) => g.cents > 0)
    .sort((a, b) => b.cents - a.cents);
  const total = groups.reduce((a, g) => a + g.cents, 0);
  return groups.map((g) => ({ ...g, share: total ? g.cents / total : 0 }));
}

const pct = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 });
export const formatShare = (share: number) => pct.format(share);

const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
/** "até out." para o ano em andamento; vazio quando o ano fechou. */
export const periodLabel = (report: FinancialReport) => {
  const n = monthsCovered(report);
  return n < 12 ? `até ${MESES[n - 1]}` : '';
};
