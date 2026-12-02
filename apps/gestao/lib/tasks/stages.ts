// Etapas em texto (importação e exportação CSV das Ações): `Escolha: jan-jul; Realiz. 1º sem: jan-jul; 2º sem: ago-dez`.
// Cada etapa = nome, dois-pontos e os meses (um mês só, `jul`, ou `de-até`); mês = abreviação (jan…dez) ou número, com
// `/26` para um mês do ano anterior (transição). `1;2`, `1` e `2` (o antigo "semestres") viram os semestres.

import { stagePreset, type TaskStage } from "@/lib/tasks/model";

const ABBR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const key = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** `jul`, `7`, `nov/26` → AAAA-MM-01 (no ano do plano, ou no ano dado depois da barra). */
function parseMonth(text: string, year: number): string | null {
  const [name, yy] = key(text).split("/");
  const n = /^\d{1,2}$/.test(name) ? Number(name) : ABBR.indexOf(name.slice(0, 3)) + 1;
  if (!n || n < 1 || n > 12) return null;
  const y = yy ? (yy.length === 2 ? 2000 + Number(yy) : Number(yy)) : year;
  if (!Number.isInteger(y)) return null;
  return `${y}-${String(n).padStart(2, "0")}-01`;
}

const showMonth = (month: string, year: number) =>
  `${ABBR[Number(month.slice(5, 7)) - 1]}${month.startsWith(String(year)) ? "" : `/${month.slice(2, 4)}`}`;

/** Etapas → texto do CSV. */
export function stagesText(stages: Pick<TaskStage, "label" | "startsOn" | "endsOn">[], year: number): string {
  return stages
    .map(
      (s) =>
        `${s.label}: ${showMonth(s.startsOn, year)}${s.endsOn === s.startsOn ? "" : `-${showMonth(s.endsOn, year)}`}`,
    )
    .join("; ");
}

/** Texto do CSV → etapas (sem id), ou o erro. */
export function parseStagesText(text: string, year: number): { stages: TaskStage[] } | { error: string } {
  const trimmed = text.trim();
  if (/^[12]([;,]\s*[12])?$/.test(trimmed)) {
    const halves = new Set(trimmed.split(/[;,]/).map((p) => p.trim()));
    return { stages: stagePreset("semestres", year).filter((_, i) => halves.has(String(i + 1))) };
  }
  const stages: TaskStage[] = [];
  for (const part of trimmed
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean)) {
    const colon = part.lastIndexOf(":");
    if (colon <= 0) return { error: `etapa "${part}" sem os meses (use Nome: jan-jul)` };
    const label = part.slice(0, colon).trim();
    const [from, to = from] = part
      .slice(colon + 1)
      .split(/[-–]/)
      .map((m) => m.trim());
    const startsOn = parseMonth(from, year);
    const endsOn = parseMonth(to, year);
    if (!label || label.length > 40) return { error: `etapa "${part}": nome de 1 a 40 letras` };
    if (!startsOn || !endsOn) return { error: `etapa "${label}": meses não reconhecidos (use jan-jul)` };
    if (endsOn < startsOn) return { error: `etapa "${label}" termina antes de começar` };
    stages.push({ id: null, label, startsOn, endsOn });
  }
  if (stages.length === 0) return { error: "informe as etapas (Nome: jan-jul; …)" };
  return { stages };
}
