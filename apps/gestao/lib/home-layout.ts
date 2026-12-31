/**
 * Encaixe dos cartões do Início em tela larga: três colunas (duas embaixo dos avisos e dos números, mais a agenda ao
 * lado) que devem terminar quase juntas. As alturas são estimadas no servidor pelo número de linhas de cada cartão, para
 * a página já sair montada, sem pulo; a diferença que sobrar é acertada por `AlignBottoms` e `BrandFill`.
 */
export type HomeColumn = 0 | 1 | 2;
export type HomeCard<K extends string> = {
  key: K;
  height: number;
  /** Coluna de costume: decide quando dois encaixes são quase iguais. */
  home: HomeColumn;
  /** Linhas que a lista ainda tem para mostrar além das primeiras. */
  spare?: number;
};

/** Altura de uma linha de lista, em px. */
export const HOME_ROW = 57;
/** Máximo de linhas à vista numa lista do Início. */
export const HOME_LIST_MAX = 12;
const GAP = 20;
/** Quanto de sobra vale a pena aceitar para manter um cartão na coluna de costume. */
const AWAY = 40;

/** Colunas com os cartões na ordem recebida e quantas linhas a mais cada lista mostra para ocupar a sobra. */
export function placeHomeCards<K extends string>(
  base: readonly [number, number, number],
  cards: readonly HomeCard<K>[],
): { columns: [K[], K[], K[]]; extra: Partial<Record<K, number>> } {
  let best: { score: number; spots: HomeColumn[] } = { score: Infinity, spots: [] };
  // poucos cartões (até 6): testa todas as combinações
  for (let code = 0; code < 3 ** cards.length; code += 1) {
    const spots = cards.map((_, i) => (Math.floor(code / 3 ** i) % 3) as HomeColumn);
    const heights = [...base];
    const spare = [0, 0, 0];
    cards.forEach((card, i) => {
      heights[spots[i]] += card.height + GAP;
      spare[spots[i]] += (card.spare ?? 0) * HOME_ROW;
    });
    const end = Math.max(...heights);
    const left = heights.reduce((sum, height, i) => sum + Math.max(0, end - height - spare[i]), 0);
    const away = cards.filter((card, i) => card.home !== spots[i]).length;
    const score = end + left + away * AWAY;
    if (score < best.score) best = { score, spots };
  }
  const heights = [...base];
  cards.forEach((card, i) => (heights[best.spots[i]] += card.height + GAP));
  const end = Math.max(...heights);
  const columns: [K[], K[], K[]] = [[], [], []];
  const extra: Partial<Record<K, number>> = {};
  cards.forEach((card, i) => {
    const column = best.spots[i];
    columns[column].push(card.key);
    const rows = Math.min(card.spare ?? 0, Math.floor((end - heights[column]) / HOME_ROW));
    if (rows > 0) {
      extra[card.key] = rows;
      heights[column] += rows * HOME_ROW;
    }
  });
  return { columns, extra };
}
