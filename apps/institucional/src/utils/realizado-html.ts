import {
  formatCents,
  formatDateBR,
  formatPlain,
  formatShare,
  formatSigned,
  groupShares,
  monthsCovered,
  periodLabel,
  rootTotal,
  sumMonths,
  type FinancialReport,
} from './financial-reports';

const MONTHS = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const MONTHS_LONG = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** Texto que veio da API, seguro dentro do HTML. */
const esc = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const icon = (paths: string, classes: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${classes}" aria-hidden="true">${paths}</svg>`;

const tone = (cents: number) => (cents < 0 ? 'text-orange-600' : !cents ? 'text-gray-300' : '');
const cell = (cents: number) => (cents ? formatPlain(cents) : '–');

/**
 * Realizado de um ano em HTML, montado no navegador com os dados do Gestão: o resultado em três números, de onde veio
 * e para onde foi o dinheiro (grupos de primeiro nível) e a grade por rubrica e mês, recolhida nos grupos. `previous`
 * é o ano anterior publicado, para comparar o mesmo período. Estilos e interação em components/transparencia/Contas.astro.
 */
export function realizadoHtml(report: FinancialReport, previous?: FinancialReport): string {
  const { year, periodEnd } = report;
  const n = monthsCovered(report);
  const partial = n < 12;
  const ate = periodLabel(report);

  const income = rootTotal(report, 'receita');
  const expense = rootTotal(report, 'despesa');
  const result = income - expense;
  const prev = previous && {
    income: rootTotal(previous, 'receita', n),
    expense: rootTotal(previous, 'despesa', n),
  };

  const rootMonths = (kind: 'receita' | 'despesa') =>
    report.rows.find((r) => r.depth === 0 && r.kind === kind)?.months ?? Array<number>(12).fill(0);
  const monthly = rootMonths('receita').map((v, m) => v - rootMonths('despesa')[m]);
  const cumulative = monthly.reduce<number[]>((acc, v, m) => [...acc, (m ? acc[m - 1] : 0) + v], []);

  // Linhas sem nenhum valor (como "Simples transferência" num ano sem transferências) não informam nada.
  const visible = report.rows.filter((r) => r.depth === 0 || r.months.some((v) => v !== 0));
  let group = '';
  const rows = visible.map((row, i) => {
    if (row.depth === 1) group = `g${year}-${i}`;
    const next = visible[i + 1];
    return {
      ...row,
      total: sumMonths(row.months),
      group: row.depth >= 2 ? group : undefined,
      toggle: row.depth === 1 && next !== undefined && next.depth >= 2 ? `g${year}-${i}` : undefined,
    };
  });
  const hasDetail = rows.some((r) => r.toggle);
  const hasNegative = rows.some((r) => r.depth > 0 && r.months.some((v) => v < 0));

  const shares = (kind: 'receita' | 'despesa') => {
    const all = groupShares(report, kind);
    const top = all.slice(0, 5);
    const rest = all.slice(5);
    if (rest.length) {
      top.push({
        name: rest.length === 1 ? rest[0].name : `Outros ${rest.length} grupos`,
        cents: rest.reduce((a, g) => a + g.cents, 0),
        share: rest.reduce((a, g) => a + g.share, 0),
      });
    }
    return top;
  };
  const composicao = [
    { titulo: 'Receitas por origem', kind: 'receita' as const, cor: 'bg-green-400', itens: shares('receita') },
    { titulo: 'Despesas por destino', kind: 'despesa' as const, cor: 'bg-orange-400', itens: shares('despesa') },
  ];
  const id = `realizado-${year}`;

  const figure = (border: string, title: string, value: string, before?: string) => `
    <div class="border-t-2 ${border} pt-3">
      <dt class="text-muted text-sm">${title} ${ate}</dt>
      <dd class="font-heading text-heading mt-1 text-3xl font-bold tabular-nums">${value}</dd>
      ${before ? `<dd class="text-muted mt-1 text-sm tabular-nums">${before} no mesmo período de ${previous!.year}</dd>` : ''}
    </div>`;

  const composition = composicao
    .map(
      (lado) => `
    <section aria-labelledby="${id}-${lado.kind}">
      <h3 id="${id}-${lado.kind}" class="text-heading text-lg font-semibold">${lado.titulo}</h3>
      <ol class="mt-4 flex flex-col gap-4">${lado.itens
        .map(
          (g) => `
        <li>
          <div class="flex items-baseline justify-between gap-4">
            <span class="text-page">${esc(g.name)}</span>
            <span class="text-heading shrink-0 text-sm font-medium tabular-nums">${formatCents(g.cents)}
              <span class="text-muted ml-2 inline-block w-10 text-right font-normal">${formatShare(g.share)}</span>
            </span>
          </div>
          <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
            <div class="h-full rounded-full ${lado.cor}" style="width: ${(g.share * 100).toFixed(1)}%"></div>
          </div>
        </li>`
        )
        .join('')}
      </ol>
    </section>`
    )
    .join('');

  const body = rows
    .map((row) => {
      const root = row.depth === 0;
      const bg = root ? (row.kind === 'receita' ? 'bg-green-50' : 'bg-orange-50') : 'bg-white';
      const label = esc(row.code ? `${row.code} ${row.name}` : row.name);
      const text = `${root || row.depth === 1 ? 'text-heading font-semibold' : 'text-page font-normal'} ${row.code ? '' : 'text-muted italic'}`;
      return `
      <tr class="${root ? 'root' : ''}"${row.group ? ` data-group="${row.group}" hidden` : ''}>
        <th scope="row" class="col-rubrica sticky left-0 z-10 text-left ${bg} ${text}" style="padding-left: ${0.75 + Math.max(0, row.depth - 1) * 1.25}rem">${
          row.toggle
            ? `<button type="button" class="-ml-1 inline-flex items-center gap-1.5 rounded text-left hover:text-purple-400 focus-visible:outline-2 focus-visible:outline-purple-300" aria-expanded="false" data-toggle="${row.toggle}">${icon('<path d="M9 6l6 6l-6 6"/>', 'size-4 shrink-0 text-purple-400 transition-transform duration-200')}${label}</button>`
            : `<span class="${row.depth === 1 ? 'pl-[1.375rem]' : ''}">${label}</span>`
        }</th>
        <td class="col-total sticky z-10 text-right font-semibold ${bg} ${tone(row.total)}">${cell(row.total)}</td>
        ${row.months
          .slice(0, n)
          .map(
            (cents) => `<td class="text-right ${root ? 'font-semibold' : ''} ${bg} ${tone(cents)}">${cell(cents)}</td>`
          )
          .join('')}
      </tr>`;
    })
    .join('');

  const signed = (cents: number) => `${cents > 0 ? '+' : ''}${cell(cents)}`;

  return `<div class="flex flex-col gap-10" data-realizado>
  <p class="text-page max-w-3xl leading-relaxed text-pretty">${
    partial
      ? `<strong class="text-heading font-semibold">Ano em andamento:</strong> contas até ${formatDateBR(periodEnd)}. Depois do fechamento, a Comissão Fiscal dá seu parecer e a Assembleia de Grupo vota as contas.`
      : `<strong class="text-heading font-semibold">Ano encerrado</strong> em 31/12/${year}.`
  }</p>

  <dl class="grid gap-x-10 gap-y-6 sm:grid-cols-3">
    ${figure('border-green-400', 'Receitas', formatCents(income), prev && formatCents(prev.income))}
    ${figure('border-orange-400', 'Despesas', formatCents(expense), prev && formatCents(prev.expense))}
    <div class="border-t-2 border-gray-800 pt-3">
      <dt class="text-muted text-sm">Resultado líquido ${ate}</dt>
      <dd class="font-heading mt-1 text-3xl font-bold tabular-nums ${result < 0 ? 'text-orange-600' : 'text-heading'}">${formatSigned(result)}</dd>
      <dd class="text-muted mt-1 text-sm text-pretty">Receitas menos despesas no período. Não é o saldo em conta.</dd>
    </div>
  </dl>

  <div class="grid gap-x-16 gap-y-10 lg:grid-cols-2">${composition}</div>

  <div>
    <div class="mb-3 flex flex-wrap items-center gap-x-6 gap-y-3">
      <h3 class="text-heading mr-auto text-lg font-semibold">Por rubrica e mês</h3>
      ${
        hasDetail
          ? `<button type="button" class="btn btn-small" aria-expanded="false" data-expand-all>${icon('<path d="M8 7l4 -4l4 4"/><path d="M8 17l4 4l4 -4"/><path d="M12 3l0 18"/>', 'size-4')}<span>Abrir todas as rubricas</span></button>`
          : ''
      }
    </div>
    <div class="relative">
      <div class="scroll-geas overflow-x-auto rounded-xl border border-gray-200 bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-300" role="region" aria-labelledby="${id}-caption" tabindex="0" data-scroller>
        <table class="realized w-max min-w-full border-separate border-spacing-0 text-sm tabular-nums">
          <caption id="${id}-caption" class="sr-only">Realizado de ${year} por rubrica e mês, em reais</caption>
          <thead>
            <tr>
              <th scope="col" class="col-rubrica sticky left-0 z-30 bg-gray-50 text-left">Rubrica</th>
              <th scope="col" class="col-total sticky z-30 bg-gray-50 text-right">Total</th>
              ${MONTHS.slice(0, n)
                .map(
                  (m, i) =>
                    `<th scope="col" class="bg-gray-50 text-right"><abbr title="${MONTHS_LONG[i]}" class="no-underline">${m}</abbr></th>`
                )
                .join('')}
            </tr>
          </thead>
          <tbody>${body}</tbody>
          <tfoot>
            <tr class="result">
              <th scope="row" class="col-rubrica sticky left-0 z-10 bg-gray-50 text-left font-semibold">Resultado do mês</th>
              <td class="col-total sticky z-10 bg-gray-50 text-right font-semibold ${result < 0 ? 'text-orange-600' : ''}">${formatPlain(result)}</td>
              ${monthly
                .slice(0, n)
                .map((cents) => `<td class="bg-gray-50 text-right font-semibold ${tone(cents)}">${signed(cents)}</td>`)
                .join('')}
            </tr>
            <tr>
              <th scope="row" class="col-rubrica sticky left-0 z-10 bg-gray-50 text-left font-normal">Acumulado no ano</th>
              <td class="col-total sticky z-10 bg-gray-50"></td>
              ${cumulative
                .slice(0, n)
                .map(
                  (cents) =>
                    `<td class="bg-gray-50 text-right ${cents < 0 ? 'text-orange-600' : 'text-muted'}">${signed(cents)}</td>`
                )
                .join('')}
            </tr>
          </tfoot>
        </table>
      </div>
      <div class="pointer-events-none absolute inset-y-px right-px w-10 rounded-r-xl bg-linear-to-l from-white to-transparent opacity-0 transition-opacity" aria-hidden="true" data-more></div>
    </div>
    <ul class="text-muted mt-3 flex flex-col gap-1 text-sm">
      <li>Valores em reais. Clique em um grupo para ver suas rubricas.</li>
      ${partial ? `<li>Os meses seguintes a ${MONTHS_LONG[n - 1]} ainda não foram publicados.</li>` : ''}
      ${hasNegative ? '<li>Valores negativos são devoluções (estornos), que reduzem o total da rubrica.</li>' : ''}
    </ul>
  </div>
</div>`;
}

/** Contas de todos os anos: o mais recente aberto, os anteriores recolhidos. */
export function contasHtml([latest, ...older]: FinancialReport[]): string {
  const details = older.map(
    (report, i) => `
  <details class="group mt-14 border-t border-gray-200 pt-6">
    <summary class="text-heading flex min-h-11 cursor-pointer list-none items-center gap-2 text-xl font-semibold [&::-webkit-details-marker]:hidden">
      ${icon('<path d="M12 5l0 14"/><path d="M5 12l14 0"/>', 'size-5 text-purple-400 transition-transform duration-200 group-open:rotate-45')}
      Contas de ${report.year}
    </summary>
    <div class="mt-8">${realizadoHtml(report, older[i + 1])}</div>
  </details>`
  );
  return realizadoHtml(latest, older[0]) + details.join('');
}
