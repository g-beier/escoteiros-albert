import { BRANCH_CHOICES, TRAINING_LINE_CHOICES, TRAINING_STATUS_CHOICES } from "@/lib/import/contract";
import type { ReadFile, ReadRow } from "@/lib/import/read";
import { EMPTY_TRAINING, type StateTraining } from "@/lib/import/state";
import { nameKey } from "@/lib/import/values";
import {
  citedPerson,
  emptyPlan,
  errorRow,
  knownEvent,
  money,
  personPayload,
  showChoice,
  showDate,
  str,
  yesNo,
  type Change,
  type PersonRef,
  type PlanContext,
  type PlannedFile,
  type RowAction,
} from "@/lib/import/plan";
import { isManagerLine, isTrainingLine, maxLevel, type TrainingLineKind } from "@/lib/associates/training";

/**
 * Plano de formação (Doc 19): formacao.csv e formacao-necessidades.csv substituem a lista de cada pessoa do arquivo;
 * formacao-cursos.csv grava o valor do curso e a situação de cada um. Depois dos eventos das Ações, que são os cursos.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const lineText = (line: string | null, branch: string | null) =>
  [line && showChoice(TRAINING_LINE_CHOICES, line), branch && showChoice(BRANCH_CHOICES, branch)]
    .filter(Boolean)
    .join(" ");

type Line = Omit<StateTraining["lines"][number], "associateId">;
type Need = Omit<StateTraining["needs"][number], "associateId" | "events" | "id"> & {
  id: string | null;
  events: string[];
  reviewed: string[];
};

type Checked<T> = { row: ReadRow; label: string; errors: string[]; person?: PersonRef; item?: T };

/** Só quem lê a Formação importa: sem o estado dela, a comparação diria que tudo é novo. */
function trainingOrErrors(file: ReadFile, ctx: PlanContext, plan: PlannedFile): StateTraining | undefined {
  if (ctx.state.training) return ctx.state.training;
  if (!ctx.state.people.length) return EMPTY_TRAINING;
  plan.rows = file.rows.map((row) =>
    errorRow(row, `linha ${row.line}`, ["só quem edita o plano de formação importa este arquivo"]),
  );
  return undefined;
}

/** Pessoas na ordem do arquivo, com as linhas de cada uma; com um erro, a pessoa inteira fica de fora. */
function byPerson<T>(rows: Checked<T>[], ctx: PlanContext, plan: PlannedFile) {
  const groups = new Map<string, { person: PersonRef; rows: Checked<T>[] }>();
  for (const checked of rows) {
    if (!checked.person) continue;
    const key = ctx.personKey(checked.person);
    const group = groups.get(key) ?? { person: checked.person, rows: [] };
    group.rows.push(checked);
    groups.set(key, group);
  }
  const good = [...groups.values()].filter((group) => {
    if (group.rows.every((checked) => !checked.errors.length)) return true;
    for (const checked of group.rows)
      if (!checked.errors.length) checked.errors.push("outra linha da mesma pessoa tem erro (a lista entra inteira)");
    return false;
  });
  for (const checked of rows)
    if (checked.errors.length) plan.rows.push(errorRow(checked.row, checked.label, checked.errors));
  return good;
}

const inFileOrder = (plan: PlannedFile) => plan.rows.sort((a, b) => a.line - b.line);

function levelError(line: TrainingLineKind, level: number) {
  return level > maxLevel(line)
    ? `${showChoice(TRAINING_LINE_CHOICES, line)} vai até o nível ${maxLevel(line)}`
    : undefined;
}

// formacao.csv --------------------------------------------------------------------------------------------------------

export function planTraining(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const training = trainingOrErrors(file, ctx, plan);
  if (!training) return plan;
  const seen = new Map<string, number>();
  const advisors = new Map<ReadRow, PersonRef>();
  const rows = file.rows.map((row): Checked<Line> => {
    const v = row.values;
    const errors = [...row.errors];
    const person = citedPerson(ctx, v, errors);
    if (person && person.branch !== "adulto") errors.push("o plano de formação é só de adultos");
    if (v.advisorId !== undefined || v.advisor !== undefined) {
      const found = ctx.findPerson(v.advisorId, v.advisor, v.advisorBirth);
      if (found.error) errors.push(found.error);
      else if (!found.person) errors.push(`APF "${str(v, "advisor") ?? ""}" não encontrado (cadastre em pessoas.csv)`);
      else if (found.person.branch !== "adulto") errors.push("o APF precisa ser adulto");
      else if (found.person === person) errors.push("ninguém é APF de si mesmo");
      else advisors.set(row, found.person);
    }
    const line = str(v, "line");
    const branch = str(v, "branch") ?? null;
    const completed = (v.completed as number | undefined) ?? 0;
    const course = (v.course as number | undefined) ?? 0;
    if (!line && (branch || v.completed !== undefined || v.course !== undefined))
      errors.push("informe a linha de formação");
    if (line && isTrainingLine(line)) {
      if (line === "escotista" && !branch) errors.push("a linha de escotista precisa do ramo");
      if (line !== "escotista" && branch) errors.push("só a linha de escotista tem ramo");
      const over = levelError(line, Math.max(completed, course));
      if (over) errors.push(over);
      if (course && course <= completed) errors.push("o curso feito precisa estar acima do nível concluído");
      const key = `${person ? ctx.personKey(person) : ""}|${line}|${branch}`;
      if (seen.has(key)) errors.push(`mesma linha de formação da linha ${seen.get(key)}`);
      seen.set(key, row.line);
    }
    const label = [person?.name ?? str(v, "person"), lineText(line ?? null, branch)].filter(Boolean).join(" · ");
    return { row, label, errors, person, item: line ? { line, branch, completed, course } : undefined };
  });

  const levels = (item: Line) => (item.course ? `${item.completed} + curso ${item.course}` : String(item.completed));
  for (const { person, rows: own } of byPerson(rows, ctx, plan)) {
    const profile = training.profiles.find((entry) => entry.associateId === person.id);
    const before = person.id ? training.lines.filter((entry) => entry.associateId === person.id) : [];
    const lines = own.flatMap((checked) => (checked.item ? [checked.item] : []));
    const advisor = own.map((checked) => advisors.get(checked.row)).find(Boolean);
    const notes = own.map((checked) => str(checked.row.values, "notes")).find(Boolean);
    const payload: Record<string, unknown> = { line: own[0]!.row.line, ...personPayload(person) };
    const changesOf = new Map(own.map((checked) => [checked, [] as Change[]]));
    const first = changesOf.get(own[0]!)!;
    if (advisor && (!advisor.id || advisor.id !== profile?.advisorId)) {
      const old = ctx.people.find((entry) => entry.id && entry.id === profile?.advisorId);
      first.push({ field: "APF", before: old?.name ?? "", after: advisor.name });
      payload.advisor = personPayload(advisor);
    }
    if (notes && notes !== (profile?.notes ?? "")) {
      first.push({ field: "observação", before: profile?.notes ?? "", after: notes });
      payload.notes = notes;
    }
    if (lines.length) {
      for (const checked of own) {
        if (!checked.item) continue;
        const old = before.find((b) => b.line === checked.item!.line && b.branch === checked.item!.branch);
        if (!old || levels(old) !== levels(checked.item))
          changesOf.get(checked)!.push({ field: "nível", before: old ? levels(old) : "", after: levels(checked.item) });
      }
      const removed = before.filter((b) => !lines.some((l) => l.line === b.line && l.branch === b.branch));
      if (removed.length)
        first.push({ field: "sai", before: removed.map((r) => lineText(r.line, r.branch)).join(", "), after: "" });
      const place = (list: Line[]) => list.map((l) => `${l.line}|${l.branch}`).join();
      if (!removed.length && lines.length === before.length && place(lines) !== place(before))
        first.push({ field: "ordem", before: "", after: "a do arquivo" });
      if (removed.length || [...changesOf.values()].flat().some((c) => c.field === "nível" || c.field === "ordem"))
        payload.lines = lines;
    }
    // sem nada a mudar, mas a pessoa ainda não está no plano
    const enters = !profile && !before.length;
    for (const checked of own) {
      const changes = changesOf.get(checked)!;
      const action: RowAction = enters ? "nova" : changes.length ? "atualiza" : "igual";
      plan.rows.push({ line: checked.row.line, action, label: checked.label, changes, errors: [], warnings: [] });
    }
    if (enters || [...changesOf.values()].some((changes) => changes.length)) plan.payload.push(payload);
  }
  inFileOrder(plan);
  return plan;
}

// formacao-necessidades.csv -------------------------------------------------------------------------------------------

const needText = (need: Pick<Need, "line" | "branch" | "level" | "title">) =>
  need.title ?? [lineText(need.line, need.branch), `nível ${need.level ?? ""}`].filter(Boolean).join(" ");
const needKey = (need: Pick<Need, "line" | "branch" | "level" | "title">) =>
  need.title ? `t:${nameKey(need.title)}` : `${need.line}|${need.branch}|${need.level}`;

export function planTrainingNeeds(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const training = trainingOrErrors(file, ctx, plan);
  if (!training) return plan;
  const seen = new Map<string, number>();
  const rows = file.rows.map((row): Checked<Need> => {
    const v = row.values;
    const errors = [...row.errors];
    const person = citedPerson(ctx, v, errors);
    if (person && person.branch !== "adulto") errors.push("o plano de formação é só de adultos");
    const id = str(v, "id") ?? null;
    if (id && seen.has(id)) errors.push(`mesmo id da linha ${seen.get(id)}`);
    if (id) seen.set(id, row.line);
    if (id && training.needs.some((need) => need.id === id && need.associateId !== person?.id))
      errors.push("o id é de uma necessidade de outra pessoa");
    const line = str(v, "line") ?? null;
    const branch = str(v, "branch") ?? null;
    const level = (v.level as number | undefined) ?? null;
    const title = str(v, "title") ?? null;
    if (!level === !title) errors.push("informe o nível ou o título (só um)");
    if (title && (line || branch)) errors.push("necessidade com título não tem linha nem ramo");
    if (branch && line !== "escotista") errors.push("só a linha de escotista tem ramo");
    if (level && !line && level !== 1) errors.push("informe a linha (só o curso Preliminar fica sem ela)");
    if (level && line && isTrainingLine(line)) {
      const over = levelError(line, level);
      if (over) errors.push(over);
      if (level === 1 && !isManagerLine(line)) errors.push("o curso Preliminar é um só: deixe a linha vazia");
    }
    const month = str(v, "month");
    const done = (v.done as boolean | undefined) ?? false;
    const doneOn = str(v, "doneOn") ?? null;
    if (doneOn && !done) errors.push("realizada em só com realizada = sim");
    const ids = (key: string) =>
      (str(v, key) ?? "")
        .split(";")
        .map((text) => text.trim().toLowerCase())
        .filter(Boolean);
    const events = [...new Set(ids("events"))];
    const reviewed = ids("reviewed");
    if (events.length > 10) errors.push("no máximo 10 cursos");
    for (const event of events)
      if (!UUID.test(event)) errors.push(`curso "${event}" não é um id do app`);
      else if (!knownEvent(ctx, event)) errors.push("curso não encontrado (envie acoes-eventos.csv junto)");
    if (reviewed.some((event) => !events.includes(event))) errors.push("curso conferido precisa estar em cursos id");
    const item: Need = {
      id,
      line,
      branch,
      level,
      title,
      month: month ? `${month.slice(0, 7)}-01` : null,
      done,
      doneOn,
      events,
      reviewed,
    };
    return {
      row,
      label: [person?.name ?? str(v, "person"), needText(item)].filter(Boolean).join(" · "),
      errors,
      person,
      item,
    };
  });

  const eventNames = new Map(training.courses.map((course) => [course.id, course.title]));
  const coursesText = (ids: string[]) => ids.map((id) => eventNames.get(id) ?? "curso do envio").join(", ");
  for (const { person, rows: own } of byPerson(rows, ctx, plan)) {
    const before = person.id ? training.needs.filter((need) => need.associateId === person.id) : [];
    const left = [...before];
    const take = (match: (need: (typeof before)[number]) => boolean) => {
      const at = left.findIndex(match);
      return at < 0 ? undefined : left.splice(at, 1)[0];
    };
    // primeiro as que têm o id do app; as outras, pelo que são
    const found = new Map(own.map((checked) => [checked, take((need) => need.id === checked.item!.id)]));
    for (const checked of own)
      if (!found.get(checked))
        found.set(
          checked,
          take((need) => needKey(need) === needKey(checked.item!)),
        );
    let changed = left.length > 0;
    const needs: Record<string, unknown>[] = [];
    own.forEach((checked, index) => {
      const item = checked.item!;
      const old = found.get(checked);
      const changes: Change[] = [];
      const compare = (field: string, a: string, b: string) => {
        if (a !== b) changes.push({ field, before: a, after: b });
      };
      if (old) {
        const oldEvents = old.events.map((event) => event.id);
        const oldReviewed = old.events.filter((event) => event.reviewed).map((event) => event.id);
        compare("necessidade", needText(old), needText(item));
        compare("mês", showDate(old.month).slice(3), showDate(item.month).slice(3));
        compare("realizada", yesNo(old.done), yesNo(item.done));
        compare("realizada em", showDate(old.doneOn), showDate(item.doneOn));
        if (oldEvents.join() !== item.events.join())
          changes.push({ field: "cursos", before: coursesText(oldEvents), after: coursesText(item.events) });
        if ([...oldReviewed].sort().join() !== [...item.reviewed].sort().join())
          changes.push({
            field: "cursos conferidos",
            before: coursesText(oldReviewed),
            after: coursesText(item.reviewed),
          });
        if (before.indexOf(old) !== index)
          changes.push({ field: "ordem", before: String(before.indexOf(old) + 1), after: String(index + 1) });
      }
      if (index === 0 && left.length)
        changes.push({ field: "sai", before: left.map((need) => needText(need)).join(", "), after: "" });
      const action: RowAction = !old ? "nova" : changes.length ? "atualiza" : "igual";
      if (action !== "igual") changed = true;
      plan.rows.push({ line: checked.row.line, action, label: checked.label, changes, errors: [], warnings: [] });
      needs.push({
        id: old?.id ?? item.id,
        line: item.line,
        branch: item.branch,
        level: item.level,
        title: item.title,
        month: item.month,
        done: item.done,
        done_on: item.doneOn,
        events: item.events,
        reviewed: item.reviewed,
      });
    });
    if (changed) plan.payload.push({ line: own[0]!.row.line, ...personPayload(person), needs });
  }
  inFileOrder(plan);
  return plan;
}

// formacao-cursos.csv -------------------------------------------------------------------------------------------------

export function planTrainingCourses(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const training = trainingOrErrors(file, ctx, plan);
  if (!training) return plan;
  const seen = new Map<string, number>();
  const prices = new Map<string, number | null>(training.courses.map((course) => [course.id, course.price]));
  const priceLine = new Map<string, number>();
  const statusText = (status: string | undefined) => showChoice(TRAINING_STATUS_CHOICES, status);
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const eventId = str(v, "eventId");
    const course = training.courses.find((entry) => entry.id === eventId);
    const price = v.price as number | undefined;
    const hasPerson = !!(v.personId || v.person);
    const person = hasPerson ? citedPerson(ctx, v, errors) : undefined;
    const name = course?.title ?? str(v, "event") ?? "curso";
    const label = [name, person?.name ?? str(v, "person")].filter(Boolean).join(" · ");
    if (eventId && !course) {
      if (!knownEvent(ctx, eventId)) errors.push("curso não encontrado (envie acoes-eventos.csv junto)");
      else if (ctx.state.tasks?.events.some((event) => event.id === eventId))
        errors.push("o evento não é de um órgão de cursos");
    }
    if (person && person.branch !== "adulto") errors.push("o plano de formação é só de adultos");
    if (price !== undefined && eventId && priceLine.has(eventId) && prices.get(eventId) !== price)
      errors.push(`valor diferente do da linha ${priceLine.get(eventId)}`);
    if (!hasPerson && price === undefined) errors.push("informe a pessoa ou o valor do curso");
    if (!hasPerson && str(v, "status")) errors.push("informe a pessoa da situação");
    const key = `${eventId}|${person ? ctx.personKey(person) : ""}`;
    if (seen.has(key)) errors.push(`repete a linha ${seen.get(key)}`);
    const current = person?.id
      ? training.participations.find((entry) => entry.eventId === eventId && entry.associateId === person.id)
      : undefined;
    const status = str(v, "status") ?? current?.status;
    const reason = str(v, "reason") ?? (status === "nao_realizado" ? current?.reason : null) ?? null;
    if (hasPerson && !status) errors.push("informe a situação da pessoa");
    if (status === "nao_realizado" && !reason) errors.push("informe o motivo de não ter realizado");
    if (status !== "nao_realizado" && str(v, "reason")) errors.push("motivo só com não realizado");
    if (errors.length || !eventId) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);
    const changes: Change[] = [];
    const payload: Record<string, unknown> = { line: row.line, eventId };
    if (price !== undefined) {
      const before = prices.get(eventId);
      if (before !== price) {
        changes.push({ field: "valor", before: before == null ? "" : money(before), after: money(price) });
        payload.price = price;
        prices.set(eventId, price);
      }
      if (!priceLine.has(eventId)) priceLine.set(eventId, row.line);
    }
    if (person) {
      const funded = (v.funded as boolean | undefined) ?? current?.funded ?? false;
      const personChanges: Change[] = [];
      if (current?.status !== status)
        personChanges.push({ field: "situação", before: statusText(current?.status), after: statusText(status) });
      if ((current?.reason ?? null) !== reason)
        personChanges.push({ field: "motivo", before: current?.reason ?? "", after: reason ?? "" });
      if ((current?.funded ?? false) !== funded)
        personChanges.push({ field: "custeado", before: yesNo(current?.funded ?? false), after: yesNo(funded) });
      if (personChanges.length) {
        changes.push(...personChanges);
        Object.assign(payload, personPayload(person), { status, reason, funded });
      }
    }
    const action: RowAction = !changes.length
      ? "igual"
      : current || (!person && course?.price != null)
        ? "atualiza"
        : "nova";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual") plan.payload.push(payload);
  }
  return plan;
}
