import type { GridColumn, GridGroup } from "./attendance-grid";
import { attendanceTotals, type SectionInfo, type YouthBlock } from "./attendance";

/** Faltas não justificadas seguidas que acendem o alerta. */
export const ABSENCE_STREAK = 3;
/** Faltas não justificadas no ano (alternadas) que acendem o alerta. */
export const ABSENCE_TOTAL = 5;

/** Sábados que já passaram com algum jovem da seção sem marca (fora os sem atividade e os "não estava"). */
export type SectionPending = { section: SectionInfo; days: string[]; cells: number };

export function youthPending(blocks: YouthBlock[], days: string[], today: string): SectionPending[] {
  const result: SectionPending[] = [];
  for (const block of blocks) {
    if (!block.section.active) continue;
    const pendingDays: string[] = [];
    let cells = 0;
    days.forEach((day, i) => {
      if (day >= today || block.off[i]) return;
      const blank = block.rows.filter((row) => {
        const cell = row.cells[i];
        return cell && !cell.off && !cell.derived && cell.mark === null;
      }).length;
      if (blank) {
        pendingDays.push(day);
        cells += blank;
      }
    });
    if (pendingDays.length) result.push({ section: block.section, days: pendingDays, cells });
  }
  return result;
}

/** Sábados com chamada mostrados por seção no Início (uns quatro meses). */
export const PRESENCE_SATURDAYS = 16;
/** Os mais novos, que dão o percentual, comparados com outros tantos antes deles. */
export const PRESENCE_RECENT = 4;
/** Queda, em pontos percentuais, que o Início destaca. */
export const PRESENCE_DROP = 10;

/** Com menos jovens que isso na chamada, o percentual e a variação são ruído: o Início mostra só a contagem. */
export const PRESENCE_MIN_YOUTH = 5;

export type SectionPresence = {
  section: SectionInfo;
  /** Últimos sábados com chamada, do mais antigo ao mais novo. */
  days: { day: string; present: number; counted: number; percent: number }[];
  /** Presença nos sábados mais novos (até 4), sobre a soma. */
  percent: number;
  /** A mesma presença em contagem, quando há jovens de menos para um percentual (`PRESENCE_MIN_YOUTH`). */
  tally: { present: number; counted: number } | null;
  /** Diferença para os sábados anteriores, em pontos; nulo com menos de 2 deles ou com poucos jovens. */
  change: number | null;
};

/** Presença por seção nos últimos sábados: OK sobre OK + F, só das marcas da própria seção. */
export function sectionPresence(blocks: YouthBlock[], days: string[], today: string): SectionPresence[] {
  const share = (list: { present: number; counted: number }[]) =>
    Math.round((list.reduce((n, d) => n + d.present, 0) / list.reduce((n, d) => n + d.counted, 0)) * 100);
  return blocks.flatMap((block) => {
    if (!block.section.active) return [];
    const held = days
      .flatMap((day, i) => {
        if (day > today || block.off[i]) return [];
        const marks = block.rows.flatMap((row) => {
          const cell = row.cells[i];
          return cell && !cell.off && cell.sectionId === block.section.id ? [cell.mark] : [];
        });
        const { present, counted, percent } = attendanceTotals(marks);
        return percent === null ? [] : [{ day, present, counted, percent }];
      })
      .slice(-PRESENCE_SATURDAYS);
    if (held.length === 0) return [];
    const recent = held.slice(-PRESENCE_RECENT);
    const before = held.slice(-2 * PRESENCE_RECENT, -PRESENCE_RECENT);
    const percent = share(recent);
    const few = Math.max(...recent.map((d) => d.counted)) < PRESENCE_MIN_YOUTH;
    return [
      {
        section: block.section,
        days: held,
        percent,
        tally: few
          ? {
              present: recent.reduce((n, d) => n + d.present, 0),
              counted: recent.reduce((n, d) => n + d.counted, 0),
            }
          : null,
        change: few || before.length < 2 ? null : percent - share(before),
      },
    ];
  });
}

/** Lançamentos de adultos que já passaram com alguém sem marca (em branco = a confirmar). */
export type SessionPending = { day: string; label: string | null; blank: number };

export function adultPending(columns: GridColumn[], groups: GridGroup[], today: string): SessionPending[] {
  const rows = groups.flatMap((g) => g.rows);
  return columns.flatMap((col, c) => {
    if (col.day >= today) return [];
    const blank = rows.filter((row) => {
      const cell = row.cells[c];
      return cell && !cell.derived && cell.mark === null;
    }).length;
    return blank ? [{ day: col.day, label: col.label, blank }] : [];
  });
}

export type AbsenceAlert = {
  associateId: string;
  name: string;
  section: SectionInfo;
  /** `seguidas`: ABSENCE_STREAK faltas seguidas; `alternadas`: ABSENCE_TOTAL no ano. */
  kind: "seguidas" | "alternadas";
  /** Faltas não justificadas contadas (depois do último OK da DME). */
  absences: number;
  /** Maior sequência de faltas seguidas. */
  streak: number;
  /** Última falta contada: o OK da DME vale até ela. */
  lastDay: string;
};

export type AbsenceCount = Pick<AbsenceAlert, "kind" | "absences" | "streak" | "lastDay">;

/**
 * Conta as faltas de uma pessoa (`byDay`: índice do sábado → "ok" ou "f", já juntando as seções) depois do OK da
 * DME (`through`) e até hoje; `null` quando não chega ao alerta. Usada no servidor (Início) e na grade, a cada marca.
 */
export function countAbsences(
  days: string[],
  byDay: Map<number, "ok" | "f">,
  through: string,
  today: string,
): AbsenceCount | null {
  let streak = 0;
  let longest = 0;
  let absences = 0;
  let lastDay = "";
  days.forEach((day, i) => {
    if (day > today || day <= through) return;
    const mark = byDay.get(i);
    if (mark === "ok") streak = 0;
    else if (mark === "f") {
      streak++;
      absences++;
      longest = Math.max(longest, streak);
      lastDay = day;
    }
  });
  if (longest < ABSENCE_STREAK && absences < ABSENCE_TOTAL) return null;
  return { kind: longest >= ABSENCE_STREAK ? "seguidas" : "alternadas", absences, streak: longest, lastDay };
}

/**
 * Jovens com faltas não justificadas (F): ABSENCE_STREAK seguidas ou ABSENCE_TOTAL no ano, contadas só depois do OK
 * da DME (`acks`: associado → último sábado já visto). Por sábado vale a marca da pessoa em qualquer seção (em
 * transição aparece nas duas): OK em alguma = presente, senão F = falta. FJ, "?", "não estava", sem atividade e sem
 * marca não contam nem quebram a sequência; só a presença quebra.
 */
export function absenceAlerts(
  blocks: YouthBlock[],
  days: string[],
  acks: Map<string, string>,
  today: string,
): AbsenceAlert[] {
  type Person = {
    name: string;
    sectionId: string | null;
    sections: Map<string, SectionInfo>;
    byDay: Map<number, "ok" | "f">;
  };
  const people = new Map<string, Person>();
  for (const block of blocks) {
    for (const row of block.rows) {
      const id = row.person.id;
      if (!row.person.active) continue;
      let person = people.get(id);
      if (!person) {
        person = { name: row.person.name, sectionId: row.person.section_id, sections: new Map(), byDay: new Map() };
        people.set(id, person);
      }
      person.sections.set(block.section.id, block.section);
      row.cells.forEach((cell, i) => {
        if (cell.off || (cell.mark !== "ok" && cell.mark !== "f")) return;
        if (cell.mark === "ok" || !person.byDay.has(i)) person.byDay.set(i, cell.mark);
      });
    }
  }
  const alerts: AbsenceAlert[] = [];
  for (const [id, person] of people) {
    const count = countAbsences(days, person.byDay, acks.get(id) ?? "", today);
    if (!count) continue;
    const section =
      (person.sectionId && person.sections.get(person.sectionId)) || [...person.sections.values()].at(-1)!;
    alerts.push({ associateId: id, name: person.name, section, ...count });
  }
  return alerts.sort((a, b) => b.lastDay.localeCompare(a.lastDay) || a.name.localeCompare(b.name, "pt-BR"));
}

/** "3 seguidas" / "5 no ano" (com o total, quando maior): o título do cartão já diz "faltas". */
export function absenceText(alert: AbsenceCount): string {
  if (alert.kind === "seguidas")
    return `${alert.streak} seguidas` + (alert.absences > alert.streak ? ` · ${alert.absences} no ano` : "");
  return `${alert.absences} no ano`;
}
