import type { AssociateFunction } from "@/lib/associates/controls";
import type { AreaMember, PersonHistory, SectionInfo, Session } from "@/lib/associates/attendance";
import { forecastGrid } from "@/lib/associates/attendance-grid";
import type { Db } from "@/lib/server/db";
import { rpc } from "@/lib/server/pg/db";

export type ForecastSession = Omit<Session, "day"> & { day: string | null; date_revision: number };
export type ForecastMark = "sim" | "nao";
export type ForecastResponse = {
  session_id: string;
  associate_id: string;
  mark: ForecastMark;
  note: string | null;
  review_status: "revisado" | "para_revisar";
};

type ForecastData = {
  sessions: ForecastSession[];
  responses: ForecastResponse[];
  people: PersonHistory[];
  functions: AssociateFunction[];
  sections: SectionInfo[];
  areas: AreaMember[];
};

export async function forecastData(db: Db, groupId: string, year: number): Promise<ForecastData> {
  return (await rpc(db, "attendance_forecast_data", { p_group_id: groupId, p_year: year })) as ForecastData;
}

/** Atividades dos próximos 30 dias sem a resposta da pessoa; 0 para quem não tem coluna na previsão. */
export async function pendingForecasts(db: Db, groupId: string, associateId: string, today: string) {
  const pending = await rpc(db, "attendance_forecast_pending", { p_group_id: groupId });
  if (!pending) return 0;
  const year = Number(today.slice(0, 4));
  // em dezembro as atividades podem já ser do ano seguinte
  const years = today.slice(5, 7) === "12" ? [year, year + 1] : [year];
  const grids = await Promise.all(
    years.map(async (y) => forecastGrid(await forecastData(db, groupId, y), y, today).groups),
  );
  return grids.flat().some((group) => group.rows.some((row) => row.associateId === associateId)) ? pending : 0;
}

export async function setForecast(
  db: Db,
  groupId: string,
  sessionId: string,
  associateId: string,
  dateRevision: number,
  mark: ForecastMark | null,
  note: string,
) {
  await rpc(db, "attendance_forecast_set", {
    p_group_id: groupId,
    p_session_id: sessionId,
    p_associate_id: associateId,
    p_date_revision: dateRevision,
    p_mark: mark,
    p_note: note,
  });
}
