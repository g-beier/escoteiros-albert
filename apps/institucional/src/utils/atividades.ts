import type { AtividadesConfig } from '~/integration/utils/configBuilder';

/** Próximo encontro de sábado a partir de hoje (datas AAAA-MM-DD, fuso de Porto Alegre). */
export type ProximoEncontro =
  | { tipo: 'atividade'; dia: string; hoje: boolean; ultimoDoAno: boolean; inicio: string; fim: string }
  | { tipo: 'ferias'; volta: string }
  | { tipo: 'sem-calendario' };

const DAY = 86_400_000;
const toTime = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const toISO = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Primeiro sábado em `iso` ou depois. */
const saturdayFrom = (iso: string) => {
  const time = toTime(iso);
  const weekday = new Date(time).getUTCDay();
  return toISO(time + ((6 - weekday + 7) % 7) * DAY);
};

/** Minutos desde a meia-noite de "13h30", "18h". */
const minutesOf = (hora: string) => {
  const [h, m = '0'] = hora.split('h');
  return Number(h) * 60 + Number(m || 0);
};

/**
 * Próximo sábado com atividade em `hoje` ou depois, pulando `semAtividade`. Num sábado com atividade,
 * conta o próprio dia até o horário de encerramento (`agoraMinutos`).
 */
export function proximoEncontro(cfg: AtividadesConfig, hoje: string, agoraMinutos = 0): ProximoEncontro {
  const periodos = [...cfg.periodos].sort((a, b) => a.inicio.localeCompare(b.inicio));
  if (!periodos.length) return { tipo: 'sem-calendario' };
  const off = new Set(cfg.semAtividade);
  const fimDe = (dia: string) =>
    cfg.mesesInverno.includes(Number(dia.slice(5, 7))) ? cfg.horario.fimInverno : cfg.horario.fim;

  for (const periodo of periodos) {
    let dia = saturdayFrom(hoje > periodo.inicio ? hoje : periodo.inicio);
    if (dia === hoje && agoraMinutos >= minutesOf(fimDe(dia))) dia = toISO(toTime(dia) + 7 * DAY);
    while (dia <= periodo.fim && off.has(dia)) dia = toISO(toTime(dia) + 7 * DAY);
    if (dia > periodo.fim) continue;
    if (hoje < periodo.inicio && saturdayFrom(hoje) < dia) return { tipo: 'ferias', volta: dia };
    const ultimoDoAno = toISO(toTime(dia) + 7 * DAY) > periodo.fim;
    return { tipo: 'atividade', dia, hoje: dia === hoje, ultimoDoAno, inicio: cfg.horario.inicio, fim: fimDe(dia) };
  }
  return { tipo: 'sem-calendario' };
}

/** "sábado, 12 de dezembro" (com o ano quando não é o ano de `hoje`). */
export function diaPorExtenso(dia: string, hoje: string) {
  const fmt = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(dia.slice(0, 4) !== hoje.slice(0, 4) ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
  return fmt.format(new Date(toTime(dia)));
}

/** Hoje e minutos desde a meia-noite em America/Sao_Paulo. */
export function agoraEmPortoAlegre(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value])
  );
  return { hoje: `${parts.year}-${parts.month}-${parts.day}`, minutos: Number(parts.hour) * 60 + Number(parts.minute) };
}
