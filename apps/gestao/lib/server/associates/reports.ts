import {
  buildDoc22,
  buildPendingReport,
  type ControlReportInput,
  type Doc22,
  type PendingReport,
} from "@/lib/associates/control-reports";
import type { Directorate } from "@/lib/associates/controls";
import { adultGrid, youthGrid } from "@/lib/associates/attendance-grid";
import { adultReport, youthReport, type AttendanceReport } from "@/lib/associates/attendance-report";
import { buildDoc10, type Doc10 } from "@/lib/associates/doc10";
import { buildDoc13, type Doc13 } from "@/lib/associates/doc13";
import { buildDoc14, type Doc14 } from "@/lib/associates/doc14";
import { buildLifeReport, type LifeReport } from "@/lib/associates/life-report";
import { buildTrainingReport, type TrainingReport } from "@/lib/associates/training-report";
import type { Db } from "@/lib/server/db";
import * as associates from "./associates";
import * as attendance from "./attendance";
import * as controls from "./controls";
import * as functions from "./functions";
import * as relatives from "./relatives";
import * as life from "./scout-life";
import * as sections from "./sections";
import * as training from "./training";

// Dados dos relatórios em PDF do Associados (/associados/relatorios). O conteúdo é montado pelas funções puras de
// lib/associates (ex.: doc10.ts); aqui só as leituras, sob RLS.

/** Item de controle que diz quem está no Paxtu (carga inicial do Doc 22). */
export const PAXTU_ITEM = "Dados individuais no Paxtu";
const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Doc 10 – Lista simples de efetivo. */
export async function doc10(db: Db, groupId: string, today: string): Promise<Doc10> {
  const [people, fns, catalog, links, items, statuses] = await Promise.all([
    associates.list(db, groupId),
    functions.list(db, groupId),
    sections.catalog(db, groupId),
    relatives.links(db, groupId),
    controls.items(db, groupId),
    controls.statuses(db, groupId),
  ]);
  const paxtuItem = items.find((item) => fold(item.name) === fold(PAXTU_ITEM));
  const paxtu = new Set(
    statuses.flatMap((row) =>
      paxtuItem && row.item_id === paxtuItem.id && row.associate_id && row.effective_status === "ok"
        ? [row.associate_id]
        : [],
    ),
  );
  return buildDoc10({ associates: people, functions: fns, sections: catalog.sections, links, paxtu, today });
}

/** Doc 14 – Datas de promessa. */
export async function doc14(db: Db, groupId: string, today: string): Promise<Doc14> {
  const [people, fns, catalog] = await Promise.all([
    associates.list(db, groupId),
    functions.list(db, groupId),
    sections.catalog(db, groupId),
  ]);
  return buildDoc14({ associates: people, functions: fns, sections: catalog.sections, today });
}

/** Doc 13 – Controle de idade dos jovens. */
export async function doc13(db: Db, groupId: string, today: string): Promise<Doc13> {
  const [people, catalog] = await Promise.all([associates.list(db, groupId), sections.catalog(db, groupId)]);
  return buildDoc13({ associates: people, sections: catalog.sections, today });
}

/** Vida escoteira: promessa, estrelas por ramo e lacunas. */
export async function lifeReport(db: Db, groupId: string, today: string): Promise<LifeReport> {
  const [people, fns, data] = await Promise.all([
    associates.list(db, groupId),
    functions.list(db, groupId),
    life.ofGroup(db, groupId),
  ]);
  return buildLifeReport({
    associates: people,
    functions: fns,
    periods: data.periods,
    stars: data.stars,
    exclusions: data.exclusions,
    today,
  });
}

async function controlInput(
  db: Db,
  groupId: string,
  today: string,
  hidden: readonly Directorate[],
): Promise<ControlReportInput> {
  const [people, fns, catalog, links, items, statuses] = await Promise.all([
    associates.list(db, groupId),
    functions.list(db, groupId),
    sections.catalog(db, groupId),
    relatives.links(db, groupId),
    controls.items(db, groupId),
    controls.statuses(db, groupId),
  ]);
  return { associates: people, functions: fns, sections: catalog.sections, links, items, statuses, hidden, today };
}

/** Doc 22 – Controle de dados (a matriz inteira). `hidden`: diretorias ocultas na tela. */
export async function doc22(db: Db, groupId: string, today: string, hidden: readonly Directorate[]): Promise<Doc22> {
  return buildDoc22(await controlInput(db, groupId, today, hidden));
}

/** Relatório de pendências do controle de dados. */
export async function pendingReport(
  db: Db,
  groupId: string,
  today: string,
  hidden: readonly Directorate[],
): Promise<PendingReport> {
  return buildPendingReport(await controlInput(db, groupId, today, hidden));
}

/** Doc 12 – Frequência dos jovens no ano (seções em `hidden` ficam de fora, como na tela). */
export async function youthAttendance(
  db: Db,
  groupId: string,
  year: number,
  today: string,
  hidden: Set<string>,
): Promise<AttendanceReport> {
  const [catalog, people, data] = await Promise.all([
    sections.catalog(db, groupId),
    attendance.histories(db, groupId),
    attendance.youthYear(db, groupId, year),
  ]);
  const { columns, groups } = youthGrid({
    year,
    period: data.period,
    today,
    sections: catalog.sections,
    people,
    marks: data.marks,
    offDays: data.offDays,
    hidden,
    onlyReview: false,
  });
  return youthReport({ year, columns, groups });
}

/** Doc 45 – Frequência dos adultos no ano. */
export async function adultAttendance(db: Db, groupId: string, year: number, today: string): Promise<AttendanceReport> {
  const [catalog, people, fns, data, settings] = await Promise.all([
    sections.catalog(db, groupId),
    attendance.histories(db, groupId),
    functions.list(db, groupId),
    attendance.adultYear(db, groupId, year),
    attendance.settings(db, groupId),
  ]);
  const { columns, groups } = adultGrid({
    year,
    today,
    sessions: data.sessions,
    people,
    functions: fns,
    sections: catalog.sections,
    areas: data.areas,
    marks: data.marks,
    onlyReview: false,
  });
  return adultReport({ year, columns, groups, highlightBelow: settings.adultHighlightPct });
}

/** Doc 19 – Plano de formação de adultos: o retrato de hoje e os cursos, ações e investimento do ano. */
export async function trainingPlan(db: Db, groupId: string, year: number, today: string): Promise<TrainingReport> {
  const [adults, courses, actions] = await Promise.all([
    training.adults(db, groupId, today),
    training.courses(db, groupId, year),
    training.actions(db, groupId, year),
  ]);
  return buildTrainingReport({ year, adults, courses, actions, today });
}
