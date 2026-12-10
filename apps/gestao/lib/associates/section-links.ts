// Texto do que uma seção leva ao ser excluída (049): só o que existe, em ordem de importância.

export type SectionLinkCounts = {
  associates: number;
  functions: number;
  moves: number;
  patrols: number;
  tasks: number;
  checks: number;
  events: number;
  months: number;
  bookings: number;
  responsibles: number;
  /** Marcas de frequência e sábados sem atividade (071). */
  attendance: number;
};

export type SectionDeletePreview = {
  /** Seção → o que ela leva ao ser excluída. */
  links: Record<string, SectionLinkCounts>;
  /** "origem:destino" → marcas das Ações da origem descartadas (o destino já tem marca no mesmo período). */
  conflicts: Record<string, number>;
  /** "origem:destino" → quem ficaria com duas funções (do mesmo tipo) na seção de destino. */
  function_conflicts: Record<string, string[]>;
};

/** Escotista com função nas duas seções: manter as duas ou só a anterior (a que já está no destino). */
export type SectionFunctionsMode = "ambas" | "anterior";

const LABELS: [keyof SectionLinkCounts, string, string][] = [
  ["associates", "associado", "associados"],
  ["functions", "função de escotista", "funções de escotista"],
  ["patrols", "equipe", "equipes"],
  ["moves", "passagem no histórico", "passagens no histórico"],
  ["tasks", "ação acompanhada", "ações acompanhadas"],
  ["checks", "marca nas Ações", "marcas nas Ações"],
  ["events", "evento", "eventos"],
  ["responsibles", "responsabilidade da área nas Ações", "responsabilidades da área nas Ações"],
  ["months", "mês como seção de serviço", "meses como seção de serviço"],
  ["bookings", "reserva de espaço", "reservas de espaço"],
  ["attendance", "registro de frequência", "registros de frequência"],
];

/** "10 associados", "1 equipe"… só dos vínculos que existem. */
export function sectionLinkItems(counts: SectionLinkCounts | undefined): string[] {
  if (!counts) return [];
  return LABELS.filter(([key]) => counts[key] > 0).map(
    ([key, one, many]) => `${counts[key]} ${counts[key] === 1 ? one : many}`,
  );
}
