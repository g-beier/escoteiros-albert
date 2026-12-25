import {
  absenceAlerts,
  adultPending,
  sectionPresence,
  youthPending,
  type AbsenceAlert,
  type SectionPending,
  type SectionPresence,
  type SessionPending,
} from "@/lib/associates/attendance-alerts";
import {
  periodSaturdays,
  youthBlocks,
  type AttendancePeriod,
  type PersonHistory,
  type SectionInfo,
  type YouthMarkRow,
} from "@/lib/associates/attendance";
import { adultGrid } from "@/lib/associates/attendance-grid";
import { SCOUT_BRANCHES } from "@/lib/associates/model";
import type { Db } from "@/lib/server/db";
import { rpc } from "@/lib/server/pg/db";
import * as attendance from "./attendance";
import * as functionsData from "./functions";
import * as sectionsData from "./sections";

// Pendências da frequência no Início (071): sábados sem marca por seção, lançamentos de adultos sem marca (DME) e
// jovens com faltas (DME e seção). A conta é a da grade (lib/associates/attendance-alerts.ts).

export type AttendanceAlerts = {
  sections: SectionPending[];
  /** Só para a DME. */
  adults: SessionPending[];
  absences: AbsenceAlert[];
  /** Presença nos últimos sábados, por seção. */
  presence: SectionPresence[];
};

export const NO_ATTENDANCE_ALERTS: AttendanceAlerts = { sections: [], adults: [], absences: [], presence: [] };

type YouthData = {
  sections: SectionInfo[];
  people: PersonHistory[];
  marks: YouthMarkRow[];
  offDays: { section_id: string; day: string }[];
  period: AttendancePeriod | null;
  acks: { associate_id: string; through_day: string }[];
};

function youthAlerts(data: YouthData, year: number, today: string, sectionIds: Set<string> | null) {
  const days = periodSaturdays(year, data.period);
  const blocks = youthBlocks({
    year,
    days,
    sections: data.sections,
    people: data.people,
    marks: data.marks,
    offDays: data.offDays,
    branchOrder: SCOUT_BRANCHES,
  }).filter((block) => !sectionIds || sectionIds.has(block.section.id));
  const acks = new Map(data.acks.map((a) => [a.associate_id, String(a.through_day).slice(0, 10)]));
  return {
    sections: youthPending(blocks, days, today),
    absences: absenceAlerts(blocks, days, acks, today),
    presence: sectionPresence(blocks, days, today),
  };
}

/**
 * Quem lê o Associados: `sectionIds` = só essas seções (escotista), `null` = todas (DME); `adults` = lançamentos de
 * adultos (DME).
 */
export async function attendanceAlerts(
  db: Db,
  groupId: string,
  today: string,
  scope: { sectionIds: Set<string> | null; adults: boolean },
): Promise<AttendanceAlerts> {
  const year = Number(today.slice(0, 4));
  const [catalog, people, youth, adultData, functions] = await Promise.all([
    sectionsData.catalog(db, groupId),
    attendance.histories(db, groupId),
    attendance.youthYear(db, groupId, year),
    scope.adults ? attendance.adultYear(db, groupId, year) : null,
    scope.adults ? functionsData.list(db, groupId) : null,
  ]);
  const result = youthAlerts(
    {
      sections: catalog.sections,
      people,
      marks: youth.marks,
      offDays: youth.offDays,
      period: youth.period,
      acks: [...youth.acks].map(([associate_id, through_day]) => ({ associate_id, through_day })),
    },
    year,
    today,
    scope.sectionIds,
  );
  let adults: SessionPending[] = [];
  if (adultData && functions) {
    const grid = adultGrid({
      year,
      today,
      sessions: adultData.sessions,
      people,
      functions,
      sections: catalog.sections,
      areas: adultData.areas,
      marks: adultData.marks,
      onlyReview: false,
    });
    adults = adultPending(grid.columns, grid.groups, today);
  }
  return { ...result, adults };
}

/** Chefe sem acesso ao Associados: só as seções em que é escotista hoje (attendance_section_data). */
export async function sectionAttendanceAlerts(db: Db, groupId: string, today: string): Promise<AttendanceAlerts> {
  const year = Number(today.slice(0, 4));
  const data = (await rpc(db, "attendance_section_data", {
    p_group_id: groupId,
    p_year: year,
  })) as unknown as YouthData;
  if (!data?.sections?.length) return NO_ATTENDANCE_ALERTS;
  return { ...youthAlerts(data, year, today, null), adults: [] };
}

export async function acknowledgeAbsences(db: Db, groupId: string, associateId: string, throughDay: string) {
  await rpc(db, "attendance_absence_ack", {
    p_group_id: groupId,
    p_associate_id: associateId,
    p_through_day: throughDay,
  });
}
