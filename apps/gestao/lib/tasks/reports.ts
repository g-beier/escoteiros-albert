// Relatórios em PDF das Ações (Doc 04 – Programa de Grupo): catálogo, nomes e conteúdo das matrizes.

import { monthName } from "@/lib/tasks/dates";
import { AREA_COLOR_FILL, CHECK_LABELS, type Attendance, type TaskCheck, type TaskRow } from "@/lib/tasks/model";
import { responsiblesLabel, taskFill } from "@/lib/tasks/labels";

export const TASK_REPORTS = [
  {
    slug: "mes",
    title: "Acompanhamento do mês",
    description: "As ações do mês com o acompanhamento dos meses anteriores.",
  },
  { slug: "programa", title: "Calendário", description: "Eventos e preparação por semana. PDF em A3, na horizontal." },
  { slug: "continuas", title: "Ações contínuas", description: "OK / NÃO de cada ação contínua, mês a mês." },
  { slug: "presenca", title: "Previsão de presença", description: "Quem pretende ir a cada evento." },
] as const;
export type TaskReportSlug = (typeof TASK_REPORTS)[number]["slug"];
export const isTaskReport = (slug: string): slug is TaskReportSlug => TASK_REPORTS.some((r) => r.slug === slug);

/** Nome no rodapé e no arquivo: "Documento 4 - Programa de Grupo 2027 - Maio". */
export const reportFooter = (planTitle: string, part: string) => `Documento 4 - ${planTitle} - ${part}`;
export const reportFile = (planYear: number, part: string, issuedOn: string) =>
  `doc-04-programa-${planYear}-${part
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}-${issuedOn}.pdf`;

/** Título da página do mês: "Programa de Grupo 2027 – Maio" ou "… – Transição – Novembro/26". */
export function monthReportTitle(planTitle: string, planYear: number, month: string) {
  return month < `${planYear}-01-01`
    ? `${planTitle} – Transição – ${monthName(month)}/${month.slice(2, 4)}`
    : `${planTitle} – ${monthName(month)}`;
}

/** Matriz das contínuas: uma linha por ação, uma coluna por mês do ano; OK, NÃO, — ou vazio (mês não acompanhado = cinza). */
export function continuousMatrix(input: {
  tasks: TaskRow[];
  checks: TaskCheck[];
  year: number;
  branchOf: (id: string) => string | null;
}) {
  const columns = Array.from({ length: 12 }, (_, i) => {
    const month = `${input.year}-${String(i + 1).padStart(2, "0")}-01`;
    return { key: month, label: monthName(month).slice(0, 3) };
  });
  const byTask = new Map<string, Map<string, TaskCheck>>();
  for (const c of input.checks) {
    if (!c.period) continue;
    const map = byTask.get(c.taskId) ?? new Map();
    map.set(c.period, c);
    byTask.set(c.taskId, map);
  }
  const lines = input.tasks
    .filter((t) => t.cadence === "continua")
    .map((t) => {
      const fill = taskFill(t.responsibles, input.branchOf);
      const cells: Record<string, { text: string; fill?: string }> = {};
      for (const c of columns) {
        const tracked = t.months.includes(Number(c.key.slice(5, 7)));
        const check = byTask.get(t.id)?.get(c.key);
        cells[c.key] = tracked
          ? { text: check?.value ? CHECK_LABELS[check.value] : "", fill: check?.value === "ok" ? fill : undefined }
          : { text: "", fill: "#D9D9D9" };
      }
      return { key: t.id, label: t.title, detail: responsiblesLabel(t.responsibles), cells };
    });
  return { columns, lines };
}

/** Matriz de presença em PDF: linhas = eventos, colunas = adultos (com a cor do grupo). */
const ATTENDANCE_INITIALS = { sim: "S", nao: "N", parcial: "P" };

export function attendanceText(a: Pick<Attendance, "answer"> | undefined) {
  return a?.answer ? ATTENDANCE_INITIALS[a.answer] : "";
}

export const DIRECTORS_FILL = AREA_COLOR_FILL.azul;
