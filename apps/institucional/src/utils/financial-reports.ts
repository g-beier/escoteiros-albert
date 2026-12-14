import { z } from 'zod';
import { realizadoAmostra } from '~/data/realizado-amostra';

/**
 * Realizado exportado pelo financeiro ("Exportar para o site", /exportar/transparencia?ano=AAAA).
 * Coloque o arquivo em src/data/prestacao-contas/; o build valida e gera a seção na página Transparência.
 * Formato definido em apps/gestao/lib/finance/export/transparency.ts (mantenha os dois em sincronia).
 */
const reportSchema = z.object({
  version: z.literal(1),
  year: z.number().int(),
  generatedAt: z.string(),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rows: z
    .array(
      z.object({
        code: z.string().nullable(),
        name: z.string(),
        kind: z.enum(['receita', 'despesa']),
        depth: z.number().int().min(0),
        months: z.array(z.number().int()).length(12),
      })
    )
    .min(1),
});

export type FinancialReport = z.infer<typeof reportSchema>;
export type FinancialReportRow = FinancialReport['rows'][number];

const files = import.meta.glob('../data/prestacao-contas/*.json', { eager: true, import: 'default' });

/**
 * Feature flag: o Realizado vem do Gestão só com TRANSPARENCY_GESTAO=on (no build e no dev).
 * Desligada, a página Transparência mostra a planilha antiga (iframe), e o prebuild não lê o banco.
 */
export const realizadoDoGestao = process.env.TRANSPARENCY_GESTAO === 'on';

/** Planilha publicada no Google Sheets, usada enquanto o Realizado do Gestão está desligado. */
export const PLANILHA_REALIZADO_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQaCuKIEqC0uPjxQFTmpWA6k0CT2qwuQesnGmcudaxE167Y5UyurJLMfaUGf6AfmE4TdbwNRP6Xksfh/pubhtml?gid=1711792376&single=true&widget=false&headers=false&chrome=false';

/**
 * Em `astro dev` sem nenhum arquivo publicado, o Realizado é a amostra fictícia de
 * src/data/realizado-amostra.ts, para desenhar a página; o build nunca a usa.
 */
export const usandoAmostra = realizadoDoGestao && import.meta.env.DEV && Object.keys(files).length === 0;

/** Relatórios publicados, do ano mais recente para o mais antigo. Arquivo inválido quebra o build. */
export function getFinancialReports(): FinancialReport[] {
  if (!realizadoDoGestao) return [];
  if (usandoAmostra) return [realizadoAmostra()];
  return Object.entries(files)
    .map(([path, data]) => {
      const parsed = reportSchema.safeParse(data);
      if (!parsed.success) throw new Error(`${path}: formato inválido — ${parsed.error.message}`);
      return parsed.data;
    })
    .sort((a, b) => b.year - a.year);
}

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
