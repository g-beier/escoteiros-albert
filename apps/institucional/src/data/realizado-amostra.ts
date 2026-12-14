import type { FinancialReport } from '~/utils/financial-reports';

/**
 * Realizado FICTÍCIO, só para desenvolver a página Transparência sem o banco do financeiro.
 * Usado apenas em `astro dev` e só quando não há nenhum arquivo em src/data/prestacao-contas/.
 * A árvore de rubricas é a do plano padrão do Gestão (seed_categories); os valores são inventados,
 * gerados de forma determinística, com o ano em andamento até outubro, um estorno e uma linha
 * "Sem rubrica detalhada", para exercitar os casos que o export real produz.
 */

type Kind = 'receita' | 'despesa';
type Node = { code: string; name: string; base?: number; months?: number[]; children?: Node[] };

const MESES_COM_DADOS = 10; // janeiro a outubro

// Gerador determinístico (mulberry32): o mesmo layout a cada recarga.
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(2026);

/** Valor mensal em centavos, com variação; `only` restringe aos meses (0 = jan) em que há movimento. */
const serie = (base: number, only?: number[]) =>
  Array.from({ length: 12 }, (_, m) => {
    if (m >= MESES_COM_DADOS) return 0;
    if (only && !only.includes(m)) return 0;
    if (!only && rand() < 0.15) return 0;
    return Math.round(base * (0.6 + rand() * 0.8)) * 100;
  });

const RECEITAS: Node = {
  code: '1',
  name: 'Receitas',
  children: [
    { code: '1.0', name: 'Simples transferência', months: serie(0) },
    { code: '1.1', name: 'Mensalidades', months: serie(5200).map((v, m) => (m < MESES_COM_DADOS ? v || 480000 : 0)) },
    { code: '1.2', name: 'Registros', months: serie(9800, [1, 2]) },
    { code: '1.3', name: 'Pastelada', months: serie(6400, [4]) },
    { code: '1.4', name: 'Bufê de Sopas', months: serie(11200, [6]) },
    { code: '1.5', name: 'Campanhas financeiras', months: serie(1500, [2, 3, 8, 9]) },
    {
      code: '1.6',
      name: 'Programa',
      children: [
        { code: '1.6.1', name: 'Acampamento de Grupo', months: serie(7800, [9]) },
        { code: '1.6.2', name: 'Acantonamento de Grupo', months: serie(5400, [5]) },
        { code: '1.6.3', name: 'Atividades da alcateia', months: serie(600, [3, 7]) },
        { code: '1.6.4', name: 'Atividades da tropa escoteira', months: serie(900, [4, 8]) },
        { code: '1.6.5', name: 'Atividades da tropa sênior', months: serie(1100, [3, 9]) },
        { code: '1.6.6', name: 'Atividades do clã pioneiro', months: serie(800, [6]) },
      ],
    },
    {
      code: '1.7',
      name: 'Lojinha',
      // Valor lançado direto em 1.7, sem filha: vira "Sem rubrica detalhada", como no export real.
      months: serie(0).map((_, m) => (m === 2 ? 15000 : 0)),
      children: [
        { code: '1.7.1', name: 'Roupas', months: serie(700) },
        { code: '1.7.2', name: 'Adesivo', months: serie(90, [1, 4, 7]) },
        { code: '1.7.3', name: 'Brechó', months: serie(350, [5, 9]) },
        { code: '1.7.4', name: 'Lenços', months: serie(420) },
        { code: '1.7.5', name: 'Material escoteiro', months: serie(380) },
      ],
    },
    { code: '1.8', name: 'Doações', months: serie(1800, [0, 3, 6, 9]) },
    { code: '1.9', name: 'Investimentos', months: serie(140) },
  ],
};

const DESPESAS: Node = {
  code: '2',
  name: 'Despesas',
  children: [
    { code: '2.0', name: 'Simples transferência', months: serie(0) },
    {
      code: '2.1',
      name: 'Despesas administrativas',
      children: [
        { code: '2.1.1', name: 'Cartório', months: serie(380, [2]) },
        { code: '2.1.2', name: 'Contabilidade', months: serie(450) },
        // Estorno de tarifa em agosto: valor negativo, como o export publica.
        { code: '2.1.3', name: 'Taxas bancárias', months: serie(65).map((v, m) => (m === 7 ? -4500 : v)) },
        { code: '2.1.4', name: 'Tributos', months: serie(120, [3]) },
        { code: '2.1.5', name: 'Registros', months: serie(8600, [1, 2]) },
        { code: '2.1.6', name: 'Telefone', months: serie(60) },
        { code: '2.1.8', name: 'Domínio e hospedagem', months: serie(310, [0]) },
        { code: '2.1.10', name: 'Material de escritório', months: serie(90, [1, 5, 8]) },
        { code: '2.1.12', name: 'Impressões / papelaria', months: serie(140, [2, 7]) },
      ],
    },
    {
      code: '2.2',
      name: 'Programa',
      children: [
        { code: '2.2.1', name: 'Escoteiro por um dia', months: serie(420, [2, 7]) },
        { code: '2.2.2', name: 'Acampamento de Grupo', months: serie(9100, [9]) },
        { code: '2.2.3', name: 'Acantonamento de Grupo', months: serie(4800, [5]) },
        { code: '2.2.4', name: 'Fórum de Jovens', months: serie(260, [3]) },
        { code: '2.2.6', name: 'Lenços', months: serie(1200, [4]) },
        { code: '2.2.9', name: 'Atividades da alcateia', months: serie(380) },
        { code: '2.2.10', name: 'Atividades da tropa escoteira', months: serie(520) },
        { code: '2.2.11', name: 'Atividades da tropa sênior', months: serie(610) },
        { code: '2.2.12', name: 'Atividades do clã pioneiro', months: serie(340) },
      ],
    },
    {
      code: '2.3',
      name: 'Gestão de Adultos',
      children: [
        { code: '2.3.1', name: 'Cursos e capacitações', months: serie(1400, [3, 8]) },
        { code: '2.3.2', name: 'Atividades de adultos', months: serie(300, [5, 11]) },
      ],
    },
    {
      code: '2.4',
      name: 'Infraestrutura',
      children: [
        { code: '2.4.1', name: 'Manutenção', months: serie(450) },
        { code: '2.4.2', name: 'Imobilizado', months: serie(3600, [6]) },
      ],
    },
    {
      code: '2.5',
      name: 'Pastelada',
      children: [
        { code: '2.5.2', name: 'Ingredientes', months: serie(1900, [4]) },
        { code: '2.5.3', name: 'Bebidas', months: serie(650, [4]) },
        { code: '2.5.4', name: 'Descartáveis', months: serie(240, [4]) },
      ],
    },
    {
      code: '2.6',
      name: 'Bufê de Sopas',
      children: [
        { code: '2.6.1', name: 'Salão, decoração e limpeza', months: serie(900, [6]) },
        { code: '2.6.2', name: 'Ingredientes', months: serie(2800, [6]) },
        { code: '2.6.3', name: 'Bebidas', months: serie(800, [6]) },
      ],
    },
    { code: '2.8', name: 'Campanhas Financeiras', months: serie(400, [2, 8]) },
  ],
};

const UNDETAILED = 'Sem rubrica detalhada';
const zeros = () => Array<number>(12).fill(0);
const add = (a: number[], b: number[]) => a.map((v, i) => v + b[i]);

/** Achata a árvore como o export do Gestão: total da rubrica = próprio + filhas, linha extra para o próprio. */
function flatten(node: Node, kind: Kind, depth: number, out: FinancialReport['rows']): number[] {
  const own = node.months ?? zeros();
  const at = out.length;
  out.push({ code: node.code, name: node.name, kind, depth, months: zeros() });
  let total = own;
  for (const child of node.children ?? []) total = add(total, flatten(child, kind, depth + 1, out));
  if (node.children?.length && own.some((v) => v !== 0)) {
    out.push({ code: null, name: UNDETAILED, kind, depth: depth + 1, months: own });
  }
  out[at].months = total;
  return total;
}

export function realizadoAmostra(): FinancialReport {
  const rows: FinancialReport['rows'] = [];
  flatten(RECEITAS, 'receita', 0, rows);
  flatten(DESPESAS, 'despesa', 0, rows);
  return { version: 1, year: 2026, generatedAt: '2026-10-31T12:00:00.000Z', periodEnd: '2026-10-31', rows };
}
