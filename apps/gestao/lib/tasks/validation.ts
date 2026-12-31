// Regras dos formulários de evento e de ação, em cima do FormData: a tela confere enquanto a pessoa preenche (ActionForm,
// `validate`) e a Server Action confere de novo antes de gravar. Cada erro diz o campo; `missing` = falta preencher.
import type { Issue } from "@geas/ui/lib/live-validation";

export const SHORT_MAX = 24;

const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const list = (data: FormData, key: string) => data.getAll(key).map((value) => String(value).trim());
/** Data completa: digitando o ano, o campo passa por valores como 0002-04-10, que ainda não valem comparar. */
const isDay = (value: string) => /^[12]\d{3}-\d{2}-\d{2}$/.test(value);
const reversed = (start: string, end: string) => isDay(start) && isDay(end) && end < start;

function titleIssue(value: string, field: string, message: string): Issue[] {
  if (!value) return [{ field, message, missing: true }];
  return value.length < 2 ? [{ field, message: "Pelo menos 2 letras.", missing: true }] : [];
}

/** Linhas repetidas com início e fim (partes, datas alternativas). */
function rangeIssues(data: FormData, startKey: string, endKey: string, startMessage: string): Issue[] {
  const ends = list(data, endKey);
  return list(data, startKey).flatMap((start, index): Issue[] => {
    const end = ends[index] ?? "";
    if (!start) return [{ field: startKey, index, message: startMessage, missing: true }];
    return reversed(start, end) ? [{ field: endKey, index, message: "O fim não pode ser antes do início." }] : [];
  });
}

const toDefine = (data: FormData, name: string, field: string) => list(data, name).includes(field);

export function eventIssues(data: FormData): Issue[] {
  const issues: Issue[] = [];
  if (!text(data, "organizerId")) issues.push({ field: "organizerId", message: "Escolha o órgão.", missing: true });
  issues.push(...titleIssue(text(data, "title"), "title", "Dê um nome ao evento."));

  const parts = list(data, "partStartsOn").length > 0;
  const start = text(data, "startsOn");
  const end = text(data, "endsOn");
  if (parts) issues.push(...rangeIssues(data, "partStartsOn", "partEndsOn", "Informe o início da parte."));
  else {
    if (!start) issues.push({ field: "startsOn", message: "Informe a data do evento.", missing: true });
    if (reversed(start, end)) issues.push({ field: "endsOn", message: "O fim não pode ser antes do início." });
    issues.push(...rangeIssues(data, "altStartsOn", "altEndsOn", "Informe a data ou remova a linha."));
  }

  const link = text(data, "link");
  if (link && !/^https?:\/\//i.test(link))
    issues.push({ field: "link", message: "O link deve começar com http:// ou https://.", missing: true });

  if (text(data, "follow") === "evento") {
    issues.push(...titleIssue(text(data, "followTitle"), "followTitle", "Dê um nome ao acompanhamento."));
    if (!list(data, "responsible").length && !toDefine(data, "taskPending", "responsavel"))
      issues.push({ field: "responsible", message: "Escolha um responsável ou marque “a definir”.", missing: true });
    const follow = text(data, "followStartsOn");
    if (!follow)
      issues.push({ field: "followStartsOn", message: "Informe o início do acompanhamento.", missing: true });
    else if (reversed(follow, end || start))
      issues.push({ field: "followStartsOn", message: "O acompanhamento não pode começar depois do evento." });
  }
  return issues;
}

/** Datas das cópias de um evento, uma por linha. Os limites vêm da tela; o banco confere de novo. */
export function duplicateIssues(
  data: FormData,
  limits?: { from: string; year: number; taken: readonly string[] },
): Issue[] {
  const dates = list(data, "copyStartsOn");
  return dates.flatMap((day, index): Issue[] => {
    const issue = (message: string, missing?: true): Issue[] => [{ field: "copyStartsOn", index, message, missing }];
    if (!day) return issue("Informe a data ou remova a linha.", true);
    if (!isDay(day)) return [];
    if (dates.indexOf(day) < index) return issue("Data repetida.");
    if (limits?.taken.includes(day)) return issue("Já existe este evento nesta data.");
    if (limits && (day < limits.from || day > `${limits.year}-12-31`)) return issue(`Fora do ano de ${limits.year}.`);
    return [];
  });
}

type StageDraft = { label?: unknown; startsOn?: unknown; endsOn?: unknown };

function stageIssues(json: string): Issue[] {
  let stages: StageDraft[];
  try {
    const raw: unknown = JSON.parse(json || "[]");
    if (!Array.isArray(raw)) throw new Error();
    stages = raw;
  } catch {
    return [{ field: "stages", message: "Etapas inválidas." }];
  }
  if (!stages.length) return [{ field: "stages", message: "Inclua pelo menos uma etapa.", missing: true }];
  return stages.flatMap((stage, index): Issue[] => {
    if (!String(stage.label ?? "").trim())
      return [{ field: "stages", index, message: "Dê um nome à etapa.", missing: true }];
    return reversed(String(stage.startsOn ?? ""), String(stage.endsOn ?? ""))
      ? [{ field: "stages", index, message: "A etapa termina antes de começar." }]
      : [];
  });
}

export function taskIssues(data: FormData): Issue[] {
  const kind = text(data, "kind");
  const cadence = text(data, "cadence");
  const issues = titleIssue(text(data, "title"), "title", "Descreva a ação.");
  if (!list(data, "responsible").length && !toDefine(data, "pending", "responsavel"))
    issues.push({ field: "responsible", message: "Escolha um responsável ou marque “a definir”.", missing: true });
  if (kind === "mes" && !text(data, "dueMonth"))
    issues.push({ field: "dueMonth", message: "Escolha o mês da ação.", missing: true });
  if ((cadence === "continua" || (kind === "sem_data" && cadence === "unica")) && !list(data, "month").length)
    issues.push({ field: "month", message: "Marque pelo menos um mês." });
  if (cadence === "etapas") issues.push(...stageIssues(text(data, "stages")));
  if (kind === "evento") {
    const due = text(data, "dueOn");
    if (!text(data, "eventId") && !due) issues.push({ field: "eventId", message: "Escolha o evento.", missing: true });
    if (reversed(text(data, "startsOn"), due))
      issues.push({ field: "dueOn", message: "O fim não pode ser antes do início." });
  }
  const unit = text(data, "unit");
  if (unit === "pessoa" && !list(data, "person").length)
    issues.push({ field: "person", message: "Escolha pelo menos uma pessoa.", missing: true });
  if (unit === "secao" && !list(data, "section").length)
    issues.push({ field: "section", message: "Marque pelo menos uma seção." });
  return issues;
}

/** Evento com nome comprido e sem nome curto: sugestão (não impede salvar), ou nulo. */
export function shortNameTip(title: string, short: string) {
  const length = title.trim().length;
  return length > SHORT_MAX && !short.trim()
    ? `O nome do evento tem ${length} caracteres. Um nome curto cabe melhor no Calendário.`
    : null;
}
