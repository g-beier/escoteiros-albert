import {
  BOOKING_STATUS_CHOICES,
  CHECK_VALUE_CHOICES,
  DIRECTORATE_CHOICES,
  PLAN_STATUS_CHOICES,
} from "@/lib/import/contract";
import type { ReadFile, Values } from "@/lib/import/read";
import type { StateTasks, StateTasksExtra } from "@/lib/import/state";
import { nameKey, parseChoice, parseDate } from "@/lib/import/values";
import {
  citedPerson,
  emptyPlan,
  errorRow,
  personPayload,
  showChoice,
  showDate,
  str,
  tasksWithBatchAdults,
  yesNo,
  type Change,
  type PlanContext,
  type PlannedFile,
  type RowAction,
} from "@/lib/import/plan";
import { CLOSED, isClosedYear, placesText } from "@/lib/import/plan-tasks";
import { OFFSITE_LABEL } from "@/lib/tasks/bookings";
import { addDays, weekday } from "@/lib/tasks/dates";
import { AREA_COLORS, isSaturdayPlace, type SaturdayPlace } from "@/lib/tasks/model";

/**
 * Planos dos arquivos das Ações que completam acoes-eventos.csv e acoes.csv (exportar tudo → importar): plano do ano,
 * órgãos, áreas, espaços, marcas do acompanhamento e reservas. Célula vazia = não muda; o payload leva o
 * registro já combinado com o que está no app.
 */

const EMPTY_EXTRA: StateTasksExtra = {
  plans: [],
  months: [],
  organizers: [],
  areas: [],
  spaces: [],
  bookings: [],
  checks: [],
};

const ALERTS = ["associados", "financeiro", "inventario", "educativos"] as const;

type TasksPlan = { tasks: StateTasks; extra: StateTasksExtra };

/** Só quem pode mudar tudo nas Ações importa: sem o estado das Ações, toda linha é erro. */
function tasksOrErrors(file: ReadFile, ctx: PlanContext, plan: PlannedFile): TasksPlan | undefined {
  const tasks = tasksWithBatchAdults(ctx);
  if (!tasks) {
    plan.rows = file.rows.map((row) =>
      errorRow(row, `linha ${row.line}`, ["só editores das Ações importam este arquivo"]),
    );
    return undefined;
  }
  return { tasks, extra: tasks.extra ?? EMPTY_EXTRA };
}

const spaced = (text: string) => text.replace(/\s+/g, " ").trim();

function compareInto(changes: Change[]) {
  return (field: string, before: string, after: string | undefined) => {
    if (after !== undefined && spaced(after) !== spaced(before)) changes.push({ field, before, after });
  };
}

const list = (text: string | undefined) =>
  (text ?? "")
    .split(";")
    .map((piece) => piece.trim())
    .filter(Boolean);

/** Seção de jovens pelo nome: do app (com id) ou criada por secoes.csv do envio (só o nome, o banco acha). */
function sectionRef(ctx: PlanContext, name: string, errors: string[]) {
  const found = ctx.sections.filter((section) => nameKey(section.name) === nameKey(name));
  if (found.length !== 1) {
    errors.push(found.length > 1 ? `há ${found.length} seções "${name}"` : `seção "${name}" não cadastrada`);
    return undefined;
  }
  return found[0]!;
}

const sectionNameOf = (ctx: PlanContext, id: string | null) =>
  id ? (ctx.sections.find((section) => section.id === id)?.name ?? "") : "";

/** Adulto pelo apelido ou nome (do app ou de pessoas.csv do envio, com id). */
function adultRef(tasks: StateTasks, text: string, errors: string[]) {
  const key = nameKey(text);
  const byNick = tasks.adults.filter((adult) => adult.nickname && nameKey(adult.nickname) === key);
  const found = byNick.length ? byNick : tasks.adults.filter((adult) => nameKey(adult.name) === key);
  if (found.length !== 1) {
    errors.push(found.length > 1 ? `há ${found.length} adultos "${text}"` : `adulto "${text}" não encontrado`);
    return undefined;
  }
  return found[0]!;
}

const adultLabel = (tasks: StateTasks, id: string) => {
  const adult = tasks.adults.find((entry) => entry.id === id);
  return adult ? (adult.nickname ?? adult.name) : id;
};

/** "06:sede; 13:extrassede" → sábados do mês com o local de cada um. */
function parsePlaces(value: string, month: string | undefined, errors: string[]) {
  const out: Record<string, SaturdayPlace> = {};
  if (!month) {
    errors.push("locais dos sábados precisam do mês");
    return out;
  }
  for (const piece of value.split(";").map((p) => p.trim())) {
    if (!piece) continue;
    const [, day, place] = /^(\d{1,2})\s*:\s*(\S+)$/.exec(piece) ?? [];
    const date = `${month.slice(0, 8)}${(day ?? "").padStart(2, "0")}`;
    const key = place && nameKey(place);
    if (!day || !isSaturdayPlace(key)) errors.push(`local "${piece}": use dia:sede, dia:extrassede ou dia:adultos`);
    else if (addDays(date, 0) !== date || weekday(date) !== 6)
      errors.push(`local "${piece}": o dia não é um sábado do mês`);
    else out[date] = key;
  }
  return out;
}

// acoes-plano.csv -----------------------------------------------------------------------------------------------------

export function planTaskPlan(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = tasksOrErrors(file, ctx, plan);
  if (!known) return plan;
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const year = v.year as number | undefined;
    const month = str(v, "month");
    if (month && !month.endsWith("-01")) errors.push("mês: use mm/aaaa");
    const key = `${year}|${month ?? ""}`;
    if (seen.has(key)) errors.push(`mesmo ${month ? "mês" : "ano"} da linha ${seen.get(key)}`);
    const service = str(v, "service") ? sectionRef(ctx, str(v, "service")!, errors) : undefined;
    if (service && service.branch === "adulto") errors.push("seção de serviço precisa ser de jovens");
    const superSaturday = str(v, "superSaturday");
    if (superSaturday && !month) errors.push("supersábado precisa do mês");
    else if (superSaturday && month && (!superSaturday.startsWith(month.slice(0, 8)) || weekday(superSaturday) !== 6))
      errors.push("supersábado: um sábado do próprio mês");
    const places = str(v, "places") !== undefined ? parsePlaces(str(v, "places")!, month, errors) : undefined;
    const label = month ? showDate(month).slice(3) : String(year ?? `linha ${row.line}`);
    if (errors.length || year === undefined) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);
    const current = known.extra.plans.find((entry) => entry.year === year);
    const currentMonth = month ? known.extra.months.find((entry) => entry.month === month) : undefined;
    const changes: Change[] = [];
    const compare = compareInto(changes);
    compare("título", current?.title ?? "", str(v, "title"));
    compare("início do plano", showDate(current?.startsOn), str(v, "startsOn") && showDate(str(v, "startsOn")));
    compare(
      "situação",
      current ? showChoice(PLAN_STATUS_CHOICES, current.status) : "",
      str(v, "status") && showChoice(PLAN_STATUS_CHOICES, str(v, "status")),
    );
    compare("observação do plano", current?.notes ?? "", str(v, "planNotes"));
    if (month) {
      compare("seção de serviço", sectionNameOf(ctx, currentMonth?.serviceSectionId ?? null), service?.name);
      compare("supersábado", showDate(currentMonth?.superSaturday), superSaturday && showDate(superSaturday));
      compare("observação do mês", currentMonth?.notes ?? "", str(v, "notes"));
      compare("locais dos sábados", placesText(currentMonth?.places ?? {}), places && placesText(places));
    }
    const action: RowAction =
      !current || (month && !currentMonth && changes.length) ? "nova" : changes.length ? "atualiza" : "igual";
    if (action !== "igual" && current?.status === "encerrado") {
      plan.rows.push(errorRow(row, label, [CLOSED(year)]));
      continue;
    }
    if (str(v, "status") || !ctx.planStatuses.has(year))
      ctx.planStatuses.set(year, str(v, "status") ?? current?.status ?? "rascunho");
    if (!current && !plan.creations.some((text) => text.includes(String(year))))
      plan.creations.push(`Programa de Grupo ${year}`);
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        year,
        ...(str(v, "title") ? { title: str(v, "title") } : {}),
        ...(str(v, "startsOn") ? { startsOn: str(v, "startsOn") } : {}),
        ...(str(v, "status") ? { status: str(v, "status") } : {}),
        ...(str(v, "planNotes") ? { planNotes: str(v, "planNotes") } : {}),
        ...(month ? { month } : {}),
        ...(service ? (service.id ? { serviceId: service.id } : { service: service.name }) : {}),
        ...(superSaturday ? { superSaturday } : {}),
        ...(str(v, "notes") ? { notes: str(v, "notes") } : {}),
        ...(places ? { places } : {}),
      });
  }
  return plan;
}

// acoes-orgaos.csv e acoes-espacos.csv --------------------------------------------------------------------------------

export function planTaskOrganizers(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = tasksOrErrors(file, ctx, plan);
  if (!known) return plan;
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const name = str(v, "name") ?? "";
    if (seen.has(nameKey(name))) errors.push(`mesmo órgão da linha ${seen.get(nameKey(name))}`);
    if (errors.length) {
      plan.rows.push(errorRow(row, name || `linha ${row.line}`, errors));
      continue;
    }
    seen.set(nameKey(name), row.line);
    const current = known.extra.organizers.find((o) => nameKey(o.name) === nameKey(name));
    const merged = {
      name: current?.name ?? name,
      short: str(v, "short") ?? current?.short ?? null,
      external: (v.external as boolean | undefined) ?? current?.external ?? false,
      commemorative: (v.commemorative as boolean | undefined) ?? current?.commemorative ?? false,
      courses: (v.courses as boolean | undefined) ?? current?.courses ?? false,
    };
    const changes: Change[] = [];
    const compare = compareInto(changes);
    if (current) {
      compare("nome curto", current.short ?? "", str(v, "short"));
      compare("de fora", yesNo(current.external), v.external === undefined ? undefined : yesNo(merged.external));
      compare(
        "datas especiais",
        yesNo(current.commemorative),
        v.commemorative === undefined ? undefined : yesNo(merged.commemorative),
      );
      compare("cursos", yesNo(current.courses), v.courses === undefined ? undefined : yesNo(merged.courses));
    }
    const action: RowAction = !current ? "nova" : changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label: merged.name, changes, errors: [], warnings: [] });
    if (action !== "igual") plan.payload.push({ line: row.line, id: current?.id ?? null, ...merged });
  }
  return plan;
}

export function planTaskSpaces(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = tasksOrErrors(file, ctx, plan);
  if (!known) return plan;
  const seen = new Map<string, number>();
  for (const [index, row] of file.rows.entries()) {
    const v = row.values;
    const errors = [...row.errors];
    const name = str(v, "name") ?? "";
    if (seen.has(nameKey(name))) errors.push(`mesmo espaço da linha ${seen.get(nameKey(name))}`);
    const requestUrl = str(v, "requestUrl") ?? null;
    if (requestUrl && !/^https:\/\/\S+$/.test(requestUrl))
      errors.push("formulário do pedido: use um endereço começando com https://");
    if (errors.length) {
      plan.rows.push(errorRow(row, name || `linha ${row.line}`, errors));
      continue;
    }
    seen.set(nameKey(name), row.line);
    ctx.taskSpaces.add(nameKey(name));
    const current = known.extra.spaces.find((space) => nameKey(space.name) === nameKey(name));
    const needsRequest = (v.needsRequest as boolean | undefined) ?? current?.needsRequest ?? false;
    const changes: Change[] = [];
    if (current && v.needsRequest !== undefined && current.needsRequest !== needsRequest)
      changes.push({ field: "precisa pedido", before: yesNo(current.needsRequest), after: yesNo(needsRequest) });
    if (current && requestUrl && current.requestUrl !== requestUrl)
      changes.push({ field: "formulário do pedido", before: current.requestUrl ?? "", after: requestUrl });
    // a ordem do arquivo é a ordem dos espaços (o banco grava a posição pela linha)
    const place = current ? known.extra.spaces.indexOf(current) : -1;
    if (current && place !== index)
      changes.push({ field: "ordem", before: String(place + 1), after: String(index + 1) });
    const action: RowAction = !current ? "nova" : changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label: current?.name ?? name, changes, errors: [], warnings: [] });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        id: current?.id ?? null,
        name: current?.name ?? name,
        needsRequest,
        requestUrl,
      });
  }
  return plan;
}

// acoes-areas.csv -----------------------------------------------------------------------------------------------------

export function planTaskAreas(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = tasksOrErrors(file, ctx, plan);
  if (!known) return plan;
  const seen = new Map<string, number>();
  for (const [index, row] of file.rows.entries()) {
    const v = row.values;
    const errors = [...row.errors];
    const short = str(v, "short") ?? "";
    const section = str(v, "section") ? sectionRef(ctx, str(v, "section")!, errors) : undefined;
    const key = section ? `s:${nameKey(section.name)}` : `a:${nameKey(short)}`;
    if (seen.has(key)) errors.push(`mesma área da linha ${seen.get(key)}`);
    const color = str(v, "color");
    if (color && !(AREA_COLORS as readonly string[]).includes(nameKey(color)))
      errors.push(`cor "${color}" inválida (${AREA_COLORS.join(", ")})`);
    const members =
      str(v, "members") !== undefined
        ? list(str(v, "members")).flatMap((text) => adultRef(known.tasks, text, errors)?.id ?? [])
        : undefined;
    const directorates =
      str(v, "directorates") !== undefined
        ? list(str(v, "directorates")).flatMap((text) => {
            const parsed = parseChoice(text, DIRECTORATE_CHOICES);
            if (parsed.error !== undefined) errors.push(parsed.error);
            return parsed.value !== undefined ? [parsed.value] : [];
          })
        : undefined;
    const alerts =
      str(v, "alerts") !== undefined
        ? list(str(v, "alerts")).flatMap((text) => {
            const found = ALERTS.find((alert) => alert === nameKey(text));
            if (!found) errors.push(`aviso "${text}" inválido (${ALERTS.join(", ")})`);
            return found ? [found] : [];
          })
        : undefined;
    if (errors.length) {
      plan.rows.push(errorRow(row, short || `linha ${row.line}`, errors));
      continue;
    }
    seen.set(key, row.line);
    const current = section
      ? known.extra.areas.find((area) => area.sectionId && area.sectionId === section.id)
      : known.extra.areas.find((area) => !area.sectionId && nameKey(area.short) === nameKey(short));
    if (section && !current && section.id) {
      plan.rows.push(errorRow(row, short, [`a seção ${section.name} não tem área no app`]));
      continue;
    }
    // seção, Diretoria e Escotistas: os membros vêm das funções e a coluna é só a ordem deles
    const ordered = !!members && (!!section || !!current?.membersFrom);
    const merged = {
      short: short || current?.short || "",
      name: str(v, "name") ?? current?.name ?? short,
      color: color ? nameKey(color) : (current?.color ?? null),
      members: (ordered ? undefined : members) ?? current?.members ?? [],
      directorates: directorates ?? current?.directorates ?? [],
      alerts: alerts ?? current?.alerts ?? [],
    };
    const changes: Change[] = [];
    const compare = compareInto(changes);
    const memberText = (ids: string[]) => ids.map((id) => adultLabel(known.tasks, id)).join("; ");
    const directorateText = (values: string[]) =>
      values
        .map((value) => showChoice(DIRECTORATE_CHOICES, value))
        .sort()
        .join("; ");
    if (current) {
      compare("sigla", current.short, short);
      compare("área", current.name, str(v, "name"));
      compare("cor", current.color ?? "", color && merged.color!);
      if (ordered) compare("ordem dos membros", memberText(current.memberOrder ?? []), memberText(members));
      else if (members) compare("membros", memberText(current.members), memberText(members));
      if (directorates) compare("diretorias", directorateText(current.directorates), directorateText(directorates));
      // a ordem do arquivo é a ordem das áreas (o banco grava a posição pela linha)
      const place = known.extra.areas.indexOf(current);
      if (place !== index) compare("ordem", String(place + 1), String(index + 1));
      if (alerts) compare("avisos", [...current.alerts].sort().join("; "), [...alerts].sort().join("; "));
    }
    const action: RowAction = !current ? "nova" : changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label: merged.short, changes, errors: [], warnings: [] });
    ctx.taskAreas.set(nameKey(merged.short), { short: merged.short, name: merged.name });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        id: current?.id ?? null,
        ...(section && !section.id ? { section: section.name } : {}),
        ...merged,
        ...(ordered ? { memberOrder: members } : {}),
      });
  }
  return plan;
}

// acoes-acompanhamento.csv --------------------------------------------------------------------------------------------

/** Ação pelo id (do app ou de acoes.csv do envio) ou por ano + código. */
function taskRef(ctx: PlanContext, tasks: StateTasks, v: Values, errors: string[]) {
  const id = str(v, "taskId");
  const year = v.year as number | undefined;
  const code = str(v, "code");
  const inApp = id ? tasks.tasks.find((task) => task.id === id) : undefined;
  if (inApp) return { id, current: inApp };
  if (id && ctx.plannedTasks.some((task) => task.id === id)) return { id };
  if (year && code) {
    const byCode = tasks.tasks.find(
      (task) => task.year === year && task.importCode?.toLowerCase() === code.toLowerCase(),
    );
    if (byCode) return { id: byCode.id, current: byCode };
    const planned = ctx.plannedTasks.find(
      (task) => task.year === year && task.code?.toLowerCase() === code.toLowerCase(),
    );
    if (planned) return planned.id ? { id: planned.id } : { year, code };
  }
  errors.push(id ? `ação ${id} não existe (envie acoes.csv junto)` : "informe a ação (ação id, ou ano + código)");
  return undefined;
}

export function planTaskChecks(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = tasksOrErrors(file, ctx, plan);
  if (!known) return plan;
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const task = taskRef(ctx, known.tasks, v, errors);
    const period = str(v, "period");
    if (period && !period.endsWith("-01")) errors.push("mês: use mm/aaaa");
    const stage = str(v, "stage");
    const section = str(v, "section") ? sectionRef(ctx, str(v, "section")!, errors) : undefined;
    const person = v.person !== undefined || v.personId !== undefined ? citedPerson(ctx, v, errors) : undefined;
    if (section && person) errors.push("marque uma seção ou uma pessoa");
    if (v.value === undefined && !str(v, "doneOn") && !str(v, "note"))
      errors.push("informe a marca, a data ou a observação");
    const label = [
      str(v, "task") ?? str(v, "code") ?? "",
      period ? showDate(period).slice(3) : stage,
      section?.name ?? person?.name,
    ]
      .filter((part): part is string => !!part)
      .join(" · ");
    const key = [
      task?.id ?? `${task?.year}|${task?.code}`,
      period,
      stage,
      section?.name,
      person ? ctx.personKey(person) : "",
    ].join("|");
    if (seen.has(key)) errors.push(`mesma marca da linha ${seen.get(key)}`);
    if (errors.length || !task) {
      plan.rows.push(errorRow(row, label || `linha ${row.line}`, errors));
      continue;
    }
    seen.set(key, row.line);
    const current = task.current
      ? known.extra.checks.find(
          (check) =>
            check.taskId === task.current!.id &&
            (stage
              ? check.stageId === task.current!.stages.find((s) => nameKey(s.label) === nameKey(stage))?.id
              : (check.period ?? null) === (task.current!.cadence === "unica" ? null : (period ?? null))) &&
            (check.sectionId ?? null) === (section?.id ?? null) &&
            (check.associateId ?? null) === (person?.id ?? null),
        )
      : undefined;
    const merged = {
      value: str(v, "value") ?? current?.value ?? null,
      doneOn: str(v, "doneOn") ?? current?.doneOn ?? null,
      note: str(v, "note") ?? current?.note ?? null,
    };
    const changes: Change[] = [];
    const compare = compareInto(changes);
    const valueText = (value: string | null) => (value ? showChoice(CHECK_VALUE_CHOICES, value) : "");
    compare("marca", valueText(current?.value ?? null), str(v, "value") && valueText(merged.value));
    compare("feita em", showDate(current?.doneOn), str(v, "doneOn") && showDate(merged.doneOn));
    compare("observação", current?.note ?? "", str(v, "note"));
    const action: RowAction = !current ? "nova" : changes.length ? "atualiza" : "igual";
    const taskYear = task.current?.year ?? task.year;
    if (action !== "igual" && taskYear !== undefined && isClosedYear(known.tasks, taskYear)) {
      plan.rows.push(errorRow(row, label, [CLOSED(taskYear)]));
      continue;
    }
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        ...(task.id ? { taskId: task.id } : { year: task.year, code: task.code }),
        ...(period ? { period } : {}),
        ...(stage ? { stage } : {}),
        ...(section ? (section.id ? { sectionId: section.id } : { section: section.name }) : {}),
        ...(person ? personPayload(person) : {}),
        ...merged,
      });
  }
  return plan;
}

// acoes-reservas.csv --------------------------------------------------------------------------------------------------

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function planTaskBookings(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = tasksOrErrors(file, ctx, plan);
  if (!known) return plan;
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const spaceName = str(v, "space") ?? "";
    const space = known.extra.spaces.find((entry) => nameKey(entry.name) === nameKey(spaceName));
    const offsite = nameKey(spaceName) === nameKey(OFFSITE_LABEL);
    if (spaceName && !offsite && !space && !ctx.taskSpaces.has(nameKey(spaceName)))
      errors.push(`espaço "${spaceName}" não existe (acoes-espacos.csv)`);
    const startsAt = str(v, "startsAt") ?? null;
    const endsAt = str(v, "endsAt") ?? null;
    for (const time of [startsAt, endsAt]) if (time && !TIME.test(time)) errors.push(`hora "${time}" inválida (hh:mm)`);
    if (startsAt && endsAt && endsAt <= startsAt) errors.push("o fim precisa ser depois do início");
    const eventId = str(v, "eventId");
    if (
      eventId &&
      !known.tasks.events.some((event) => event.id === eventId) &&
      !ctx.plannedTaskEvents.some((event) => event.id === eventId)
    )
      errors.push("evento não encontrado (envie acoes-eventos.csv junto)");
    const section = str(v, "section") ? sectionRef(ctx, str(v, "section")!, errors) : undefined;
    const areaShort = str(v, "area");
    const area = areaShort ? known.extra.areas.find((entry) => nameKey(entry.short) === nameKey(areaShort)) : undefined;
    if (areaShort && !area && !ctx.taskAreas.has(nameKey(areaShort))) errors.push(`área "${areaShort}" não existe`);
    const date = str(v, "date") ?? "";
    if (date && weekday(date) !== 6) errors.push("as reservas são só para os sábados");
    const label = `${spaceName} · ${showDate(date)}${startsAt ? ` ${startsAt}` : ""}`;
    // fora da sede não ocupa espaço: várias seções no mesmo horário
    const who = offsite ? [nameKey(str(v, "section") ?? ""), nameKey(areaShort ?? "")] : [];
    const key = [nameKey(spaceName), date, startsAt, endsAt, ...who].join("|");
    if (seen.has(key)) errors.push(`mesma reserva da linha ${seen.get(key)}`);
    if (errors.length) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);
    const current = known.extra.bookings.find(
      (b) =>
        (offsite
          ? !b.spaceId && b.sectionId === (section ? section.id : null) && b.areaId === (area?.id ?? null)
          : !!space && b.spaceId === space.id) &&
        b.date === date &&
        b.startsAt === startsAt &&
        b.endsAt === endsAt,
    );
    const status = str(v, "status") ?? current?.status ?? "pedido";
    const notes = str(v, "notes") ?? current?.notes ?? null;
    const changes: Change[] = [];
    const compare = compareInto(changes);
    if (current) {
      compare(
        "situação",
        showChoice(BOOKING_STATUS_CHOICES, current.status),
        str(v, "status") && showChoice(BOOKING_STATUS_CHOICES, status),
      );
      compare("observação", current.notes ?? "", str(v, "notes"));
    }
    const action: RowAction = !current ? "nova" : changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        id: current?.id ?? null,
        space: offsite ? OFFSITE_LABEL : (space?.name ?? spaceName),
        date,
        startsAt,
        endsAt,
        eventId: eventId ?? current?.eventId ?? null,
        ...(section
          ? section.id
            ? { sectionId: section.id }
            : { section: section.name }
          : { sectionId: current?.sectionId ?? null }),
        area: area?.short ?? areaShort ?? null,
        status,
        notes,
      });
  }
  return plan;
}

// acoes-comentarios.csv ------------------------------------------------------------------------------------------

/** `dd/mm/aaaa[ hh:mm[:ss]]` → `aaaa-mm-ddThh:mm:ss`. */
function moment(text: string | undefined, column: string, errors: string[]): string | null {
  if (!text) return null;
  const [day = "", time = "00:00"] = text.trim().split(/\s+/);
  const date = parseDate(day);
  if (date.error !== undefined || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) {
    errors.push(`${column}: "${text}" inválida (dd/mm/aaaa hh:mm:ss)`);
    return null;
  }
  return `${date.value}T${time.length === 5 ? `${time}:00` : time}`;
}

/** Cria os comentários que faltam, pelo id; um que já existe não muda. O que se responde vem antes da resposta. */
export function planTaskComments(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = tasksOrErrors(file, ctx, plan);
  if (!known) return plan;
  const inApp = new Map((known.extra.comments ?? []).map((comment) => [comment.id, comment]));
  const seen = new Map<string, number>();
  const inFile = new Map(file.rows.map((row) => [str(row.values, "id"), row.values]));
  const roots: PlannedFile["payload"] = [];
  const replies: PlannedFile["payload"] = [];
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const id = str(v, "id") ?? "";
    const taskId = str(v, "taskId");
    const eventId = str(v, "eventId");
    const deleted = v.deleted === true;
    const body = str(v, "body");
    const label = str(v, "title") ?? `linha ${row.line}`;
    if (seen.has(id)) errors.push(`mesmo comentário da linha ${seen.get(id)}`);
    const current = inApp.get(id);
    if (current && !errors.length) {
      seen.set(id, row.line);
      plan.rows.push({ line: row.line, action: "igual", label, changes: [], errors: [], warnings: [] });
      continue;
    }
    const task = taskId ? known.tasks.tasks.find((t) => t.id === taskId) : undefined;
    const event = eventId ? known.tasks.events.find((e) => e.id === eventId) : undefined;
    if (!taskId === !eventId) errors.push("informe a ação id ou o evento id (um só)");
    else if (taskId && !task && !ctx.plannedTasks.some((t) => t.id === taskId))
      errors.push("ação não encontrada (envie acoes.csv junto)");
    else if (eventId && !event && !ctx.plannedTaskEvents.some((e) => e.id === eventId))
      errors.push("evento não encontrado (envie acoes-eventos.csv junto)");
    const year = (task ?? event)?.year;
    if (isClosedYear(known.tasks, year)) errors.push(CLOSED(year!));
    const parentId = str(v, "parentId");
    if (parentId) {
      const kept = inApp.get(parentId);
      const sent = inFile.get(parentId);
      const same = kept
        ? !kept.parentId && kept.taskId === (taskId ?? null) && kept.eventId === (eventId ?? null)
        : sent && !str(sent, "parentId") && str(sent, "taskId") === taskId && str(sent, "eventId") === eventId;
      if (!same) errors.push("resposta a: não é um comentário inicial da mesma ação ou evento");
    }
    if (!deleted && !body) errors.push("escreva o texto (ou apagado = sim)");
    const person = v.person !== undefined || v.personId !== undefined ? citedPerson(ctx, v, errors) : undefined;
    const createdAt = moment(str(v, "createdAt"), "data", errors);
    const editedAt = moment(str(v, "editedAt"), "editado em", errors);
    if (errors.length) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(id, row.line);
    plan.rows.push({ line: row.line, action: "nova", label, changes: [], errors: [], warnings: [] });
    (parentId ? replies : roots).push({
      line: row.line,
      id,
      taskId: taskId ?? null,
      eventId: eventId ?? null,
      parentId: parentId ?? null,
      ...(person ? personPayload(person) : {}),
      createdAt,
      editedAt,
      deleted,
      body: deleted ? null : body,
    });
  }
  plan.payload.push(...roots, ...replies);
  return plan;
}
