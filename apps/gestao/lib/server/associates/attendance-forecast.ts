import type { AssociateFunction } from "@/lib/associates/controls";
import type { AreaMember, PersonHistory, SectionInfo, Session } from "@/lib/associates/attendance";
import { forecastGrid } from "@/lib/associates/attendance-grid";
import type { Db } from "@/lib/server/db";
import { addDays } from "@/lib/tasks/dates";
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

export type PendingForecast = { id: string; day: string; label: string | null };

/** Dias à frente cobrados no Início; o mesmo prazo de `attendance_forecast_pending`. */
const PENDING_DAYS = 30;

/** Atividades dos próximos 30 dias sem a resposta da pessoa, em ordem de data; vazia para quem não tem coluna. */
export async function pendingForecasts(
  db: Db,
  groupId: string,
  associateId: string,
  today: string,
): Promise<PendingForecast[]> {
  const pending = await rpc(db, "attendance_forecast_pending", { p_group_id: groupId });
  if (!pending) return [];
  const year = Number(today.slice(0, 4));
  // em dezembro as atividades podem já ser do ano seguinte
  const years = today.slice(5, 7) === "12" ? [year, year + 1] : [year];
  const data = await Promise.all(years.map(async (y) => ({ year: y, ...(await forecastData(db, groupId, y)) })));
  const hasColumn = data.some((d) =>
    forecastGrid(d, d.year, today).groups.some((group) => group.rows.some((row) => row.associateId === associateId)),
  );
  if (!hasColumn) return [];
  const answered = new Set(
    data.flatMap((d) => d.responses.filter((r) => r.associate_id === associateId).map((r) => r.session_id)),
  );
  const limit = addDays(today, PENDING_DAYS);
  const sessions = new Map<string, PendingForecast>();
  for (const { id, day, label } of data.flatMap((d) => d.sessions))
    if (day && day >= today && day <= limit && !answered.has(id)) sessions.set(id, { id, day, label });
  return [...sessions.values()].sort((a, b) => a.day.localeCompare(b.day));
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
