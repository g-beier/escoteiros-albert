import { ADULT_ATTENDANCE_CHOICES, YOUTH_ATTENDANCE_CHOICES } from "@/lib/import/contract";
import type { ReadFile } from "@/lib/import/read";
import { EMPTY_ATTENDANCE, EMPTY_FORECAST } from "@/lib/import/state";
import {
  citedPerson,
  emptyPlan,
  errorRow,
  knownEvent,
  personPayload,
  showChoice,
  str,
  yesNo,
  type Change,
  type PlanContext,
  type PlannedFile,
  type RowAction,
} from "@/lib/import/plan";

/**
 * Frequência (071): frequencia-jovens.csv e frequencia-adultos.csv. Gravam a marca de cada linha e nunca apagam;
 * nos adultos, o lançamento é data + rótulo (o que falta é criado).
 */

const dayLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const isSaturday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() === 6;
const labelKey = (label: string | null | undefined) => (label ?? "").trim().toLowerCase();

// frequencia-jovens.csv ---------------------------------------------------------------------------------------------

export function planYouthAttendance(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const attendance = ctx.state.attendance ?? EMPTY_ATTENDANCE;
  const marks = new Map(attendance.youth.map((m) => [`${m.associateId}|${m.sectionId}|${m.day}`, m.mark]));
  const off = new Set(attendance.off.map((o) => `${o.sectionId}|${o.day}`));
  const seen = new Map<string, number>();
  const markText = (mark: string | undefined) => (mark ? showChoice(YOUTH_ATTENDANCE_CHOICES, mark) : "");

  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const date = str(v, "date");
    const mark = str(v, "mark");
    const sectionName = str(v, "section") ?? "";
    const found = sectionName ? ctx.findSectionByName(sectionName) : {};
    if (found.error) errors.push(found.error);
    const section = found.section;
    if (date && !isSaturday(date)) errors.push(`${dayLabel(date)} não é sábado`);
    const dayOff = mark === "sem_atividade";
    const hasPerson = !!(v.personId || v.person);
    if (dayOff && hasPerson) errors.push("sem atividade vale para a seção inteira: deixe a pessoa vazia");
    if (!dayOff && !hasPerson && mark) errors.push("informe a pessoa");
    const person = !dayOff && hasPerson ? citedPerson(ctx, v, errors) : undefined;
    const who = dayOff ? "sem atividade" : (person?.name ?? str(v, "person") ?? "");
    const label = `${who} · ${section?.name ?? sectionName} · ${date ? dayLabel(date) : ""}`;
    const sectionKey = section?.id ?? `n:${sectionName}`;
    const key = `${dayOff ? "off" : person ? ctx.personKey(person) : ""}|${sectionKey}|${date}`;
    if (seen.has(key)) errors.push(`repete a linha ${seen.get(key)}`);
    if (errors.length || !section || !date || !mark || (!dayOff && !person)) {
      plan.rows.push(errorRow(row, label, errors.length ? errors : ["linha incompleta"]));
      continue;
    }
    seen.set(key, row.line);

    const sectionRef = section.id ? { sectionId: section.id } : { section: section.name };
    let action: RowAction;
    const changes: Change[] = [];
    if (dayOff) {
      action = section.id && off.has(`${section.id}|${date}`) ? "igual" : "nova";
      if (action === "nova") changes.push({ field: "sábado", before: "", after: "sem atividade" });
    } else {
      const current = person!.id && section.id ? marks.get(`${person!.id}|${section.id}|${date}`) : undefined;
      action = !current ? "nova" : current === mark ? "igual" : "atualiza";
      if (action !== "igual") changes.push({ field: "marca", before: markText(current), after: markText(mark) });
    }
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        ...(person ? personPayload(person) : {}),
        ...sectionRef,
        date,
        mark,
      });
  }
  return plan;
}

// frequencia-adultos.csv --------------------------------------------------------------------------------------------

export function planAdultAttendance(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const attendance = ctx.state.attendance ?? EMPTY_ATTENDANCE;
  const sessions = new Map<string, string>();
  for (const session of attendance.sessions) {
    const key = `${session.day}|${labelKey(session.label)}`;
    if (!sessions.has(key)) sessions.set(key, session.id);
  }
  const marks = new Map(attendance.adult.map((m) => [`${m.sessionId}|${m.associateId}`, m]));
  const created = new Set<string>();
  const seen = new Map<string, number>();
  const markText = (mark: string | undefined) => (mark ? showChoice(ADULT_ATTENDANCE_CHOICES, mark) : "");

  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const date = str(v, "date");
    const text = str(v, "label")?.trim() || "";
    const mark = str(v, "mark");
    const hasPerson = !!(v.personId || v.person);
    if (mark && !hasPerson) errors.push("informe a pessoa da marca");
    const note = str(v, "note")?.trim();
    if (note && !mark) errors.push("a observação precisa da marca na mesma linha");
    const person = hasPerson ? citedPerson(ctx, v, errors) : undefined;
    const warnings: string[] = [];
    if (person && person.branch !== "adulto")
      warnings.push(`${person.name} não é adulto: a marca não aparece na grade`);
    const sessionLabel = `${date ? dayLabel(date) : ""}${text ? ` ${text}` : ""}`;
    const label = person ? `${sessionLabel} · ${person.name}` : sessionLabel;
    const sessionKey = `${date}|${labelKey(text)}`;
    const key = `${sessionKey}|${person ? ctx.personKey(person) : ""}`;
    if (person && seen.has(key)) errors.push(`repete a linha ${seen.get(key)}`);
    if (errors.length || !date || (hasPerson && !person)) {
      plan.rows.push(errorRow(row, label, errors.length ? errors : ["linha incompleta"]));
      continue;
    }
    if (person) seen.set(key, row.line);

    const sessionId = sessions.get(sessionKey);
    const newSession = !sessionId && !created.has(sessionKey);
    if (newSession) {
      created.add(sessionKey);
      plan.creations.push(`Novo lançamento ${sessionLabel}`);
    }
    const changes: Change[] = [];
    let action: RowAction;
    if (!person || !mark) {
      // só o lançamento (ou pessoa sem marca = a confirmar: nada a gravar)
      action = newSession ? "nova" : "igual";
    } else {
      const current = sessionId && person.id ? marks.get(`${sessionId}|${person.id}`) : undefined;
      if (current?.mark !== mark)
        changes.push({ field: "marca", before: markText(current?.mark), after: markText(mark) });
      if (note && note !== (current?.note ?? ""))
        changes.push({ field: "observação", before: current?.note ?? "", after: note });
      action = !current ? "nova" : changes.length ? "atualiza" : "igual";
    }
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        date,
        label: text,
        ...(person && mark ? { ...personPayload(person), mark, ...(note ? { note } : {}) } : {}),
      });
  }
  return plan;
}

// frequencia-config.csv ---------------------------------------------------------------------------------------------

export function planAttendanceConfig(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const attendance = ctx.state.attendance ?? EMPTY_ATTENDANCE;
  const seen = new Map<number, number>();
  let highlightDone = false;
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const year = v.year as number | undefined;
    const start = str(v, "start");
    const end = str(v, "end");
    if (year !== undefined && seen.has(year)) errors.push(`mesmo ano da linha ${seen.get(year)}`);
    if (!start !== !end) errors.push("informe o primeiro e o último sábado");
    if (start && end && start > end) errors.push("primeiro sábado depois do último");
    if (year !== undefined && start && end && (Number(start.slice(0, 4)) !== year || Number(end.slice(0, 4)) !== year))
      errors.push(`as datas precisam ser de ${year}`);
    const label = String(year ?? `linha ${row.line}`);
    if (errors.length || year === undefined) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(year, row.line);
    const changes: Change[] = [];
    const payload: Record<string, unknown> = { line: row.line, year };
    const current = attendance.periods?.find((p) => p.year === year);
    if (start && end && (current?.starts !== start || current?.ends !== end)) {
      changes.push({
        field: "período",
        before: current ? `${dayLabel(current.starts)} – ${dayLabel(current.ends)}` : "",
        after: `${dayLabel(start)} – ${dayLabel(end)}`,
      });
      Object.assign(payload, { starts: start, ends: end });
    }
    if (!highlightDone && v.highlight !== undefined) {
      highlightDone = true;
      if (v.highlight !== (attendance.highlight ?? null)) {
        changes.push({
          field: "destaque adultos",
          before: attendance.highlight == null ? "" : `${attendance.highlight}%`,
          after: `${v.highlight}%`,
        });
        payload.highlight = v.highlight;
      }
    }
    const action: RowAction = !changes.length ? "igual" : current || !payload.starts ? "atualiza" : "nova";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (changes.length) plan.payload.push(payload);
  }
  return plan;
}

// frequencia-previsao.csv -------------------------------------------------------------------------------------------

export function planAttendanceForecast(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const forecast = ctx.state.forecast ?? EMPTY_FORECAST;
  const responses = new Map(forecast.responses.map((r) => [`${r.sessionId}|${r.associateId}`, r]));
  const linked = new Set<string>();
  const seen = new Map<string, number>();
  const markText = (mark: string | undefined) => (mark ? showChoice(ADULT_ATTENDANCE_CHOICES, mark) : "");

  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const date = str(v, "date");
    const text = str(v, "label")?.trim() ?? "";
    const eventId = str(v, "eventId");
    const mark = str(v, "mark");
    const note = str(v, "note")?.trim();
    const hasPerson = !!(v.personId || v.person);
    if (!date && !eventId) errors.push("informe a data (só um evento com data a definir fica sem ela)");
    if (eventId && !knownEvent(ctx, eventId)) errors.push("evento não encontrado (envie acoes-eventos.csv junto)");
    if (mark && !hasPerson) errors.push("informe a pessoa da resposta");
    if (hasPerson && !mark) errors.push("informe a resposta da pessoa");
    if (!hasPerson && !eventId && !errors.length) errors.push("informe a pessoa ou o evento do lançamento");
    const person = hasPerson ? citedPerson(ctx, v, errors) : undefined;
    if (person && person.branch !== "adulto") errors.push("a previsão é só de adultos");
    const sessionLabel = [date ? dayLabel(date) : "a definir", text || str(v, "event")].filter(Boolean).join(" ");
    const label = person ? `${sessionLabel} · ${person.name}` : sessionLabel;
    const sessionKey = eventId ?? `${date}|${labelKey(text)}`;
    const key = `${sessionKey}|${person ? ctx.personKey(person) : ""}`;
    if (seen.has(key)) errors.push(`repete a linha ${seen.get(key)}`);
    if (errors.length) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);

    const ofEvent = eventId ? forecast.sessions.find((s) => s.eventId === eventId) : undefined;
    const session =
      ofEvent ??
      forecast.sessions.find(
        (s) => s.day === (date ?? null) && !!date && labelKey(s.label) === labelKey(text) && !(eventId && s.eventId),
      );
    const changes: Change[] = [];
    let newLink = false;
    if (eventId && !ofEvent && !linked.has(eventId)) {
      newLink = true;
      linked.add(eventId);
      changes.push({ field: "evento", before: "", after: str(v, "event") ?? "ligado" });
    }
    const current = session && person?.id ? responses.get(`${session.id}|${person.id}`) : undefined;
    if (person) {
      if (current?.mark !== mark)
        changes.push({ field: "resposta", before: markText(current?.mark), after: markText(mark) });
      if (note && note !== (current?.note ?? ""))
        changes.push({ field: "observação", before: current?.note ?? "", after: note });
      if (v.stale !== undefined && v.stale !== (current?.stale ?? false))
        changes.push({ field: "rever", before: yesNo(current?.stale ?? false), after: yesNo(!!v.stale) });
    }
    const action: RowAction = !changes.length ? "igual" : current || (!person && !newLink) ? "atualiza" : "nova";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        ...(date ? { date } : {}),
        label: text,
        ...(eventId ? { eventId } : {}),
        ...(person
          ? {
              ...personPayload(person),
              mark,
              ...(note ? { note } : {}),
              ...(v.stale !== undefined ? { stale: v.stale } : {}),
            }
          : {}),
      });
  }
  return plan;
}
