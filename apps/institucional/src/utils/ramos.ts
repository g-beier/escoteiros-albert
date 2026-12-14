/**
 * Faixas etárias dos ramos (Escoteiros do Brasil), única fonte para o site.
 * Mesma convenção do Gestão (`TRANSITIONS` em apps/gestao/lib/associates/alerts.ts):
 * a passagem ao ramo seguinte acontece aos 11, 15 e 18 anos, e o Pioneiro vai até os 21.
 */
export const RAMOS = {
  lobinho: { nome: 'Ramo Lobinho', idades: '6 e meio a 10 anos', extenso: 'de 6 anos e meio a 10 anos' },
  escoteiro: { nome: 'Ramo Escoteiro', idades: '11 a 14 anos', extenso: 'de 11 a 14 anos' },
  senior: { nome: 'Ramo Sênior', idades: '15 a 17 anos', extenso: 'de 15 a 17 anos' },
  pioneiro: { nome: 'Ramo Pioneiro', idades: '18 a 21 anos', extenso: 'de 18 a 21 anos' },
} as const;
