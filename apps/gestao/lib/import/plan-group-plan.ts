import { GOAL_OUTCOME_CHOICES, GROUP_PLAN_STATUS_CHOICES, INDICATOR_PRIORITY_CHOICES } from "@/lib/import/contract";
import {
  emptyPlan,
  errorRow,
  showChoice,
  str,
  tasksWithBatchAdults,
  yesNo,
  type Change,
  type PlanContext,
  type PlannedFile,
} from "@/lib/import/plan";
import type { ReadFile } from "@/lib/import/read";
import { EMPTY_GROUP_PLAN, type StateGroupPlan, type StateTasks } from "@/lib/import/state";
import { nameKey } from "@/lib/import/values";
import { ANSWERS, defaultDueYear, MAX_PLAN_INDICATORS, isIndicatorArea, plainStatement } from "@/lib/tasks/group-plan";
import { parseOrigins } from "@/lib/tasks/labels";

/**
 * indicadores.csv, plano-de-grupo.csv, plano-metas.csv e plano-resultados.csv (Doc 02). Célula vazia = não muda. Plano aprovado ou encerrado que
 * já está no app não muda por aqui: é preciso reabrir na tela.
 */

type Known = { tasks: StateTasks; group: StateGroupPlan };

function knownOrErrors(file: ReadFile, ctx: PlanContext, plan: PlannedFile): Known | undefined {
  const tasks = tasksWithBatchAdults(ctx);
  if (tasks) return { tasks, group: tasks.groupPlan ?? EMPTY_GROUP_PLAN };
  plan.rows = file.rows.map((row) =>
    errorRow(row, `linha ${row.line}`, ["só editores das Ações importam este arquivo"]),
  );
  return undefined;
}

const spaced = (text: string) => text.replace(/\s+/g, " ").trim();
const compareInto = (changes: Change[]) => (field: string, before: string | null, after: string | null | undefined) => {
  if (after !== undefined && spaced(after ?? "") !== spaced(before ?? ""))
    changes.push({ field, before: before ?? "", after: after ?? "" });
};
/** "69", "069" e "g1" → "069", "G01". */
const codeOf = (text: string) => {
  const [origin] = parseOrigins(text);
  return origin?.kind === "indicador" ? origin.code : null;
};

export function planGroupIndicators(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = knownOrErrors(file, ctx, plan);
  if (!known) return plan;
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const typed = str(v, "code") ?? "";
    const code = codeOf(typed);
    const current = known.group.indicators.find((item) => item.code === code);
    const label = `${code ?? typed} ${(str(v, "text") ?? current?.text ?? "").slice(0, 60)}`.trim();
    if (typed && !code) errors.push(`código ${typed}: use 3 números ou G01, G02…`);
    if (code && seen.has(code)) errors.push(`mesmo indicador da linha ${seen.get(code)}`);
    if (code && !current && !code.startsWith("G")) errors.push(`indicador ${code} não existe no catálogo`);
    const area = str(v, "area") ?? current?.area;
    if (area && !isIndicatorArea(area)) errors.push(`área ${area} não existe`);
    const text = str(v, "text") ?? current?.text;
    if (!area) errors.push("informe a área");
    if (!text) errors.push("informe o texto");
    if (errors.length || !code || !area || !text) {
      plan.rows.push(errorRow(row, label || `linha ${row.line}`, errors));
      continue;
    }
    seen.set(code, row.line);
    ctx.indicatorCodes.add(code);
    const priority = str(v, "priority");
    const merged = {
      code,
      area,
      text,
      priority: priority ? Number(priority) : (current?.priority ?? null),
      edition: str(v, "edition") ?? current?.edition ?? null,
      active: (v.active as boolean | undefined) ?? current?.active ?? true,
    };
    ctx.indicatorTexts.set(code, { area, text });
    const changes: Change[] = [];
    if (current) {
      const compare = compareInto(changes);
      const shown = (value: number | null) =>
        showChoice(INDICATOR_PRIORITY_CHOICES, value === null ? null : String(value));
      compare("área", current.area, merged.area);
      compare("indicador", current.text, merged.text);
      compare("prioridade", shown(current.priority), shown(merged.priority));
      compare("nova edição", current.edition, merged.edition);
      compare("ativo", yesNo(current.active), yesNo(merged.active));
    }
    const action = !current ? "nova" : changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual") plan.payload.push({ line: row.line, ...merged });
  }
  return plan;
}

const LOCKED = (year: number, status: string) =>
  `o Plano de Grupo ${year} está ${showChoice(GROUP_PLAN_STATUS_CHOICES, status)}: reabra na tela para mudar`;

export function planGroupPlans(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = knownOrErrors(file, ctx, plan);
  if (!known) return plan;
  const seen = new Map<string, number>();
  const added = new Map<number, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const year = typeof v.startYear === "number" ? v.startYear : undefined;
    const typed = str(v, "code");
    const code = typed ? codeOf(typed) : null;
    const label = [year, code ?? typed].filter(Boolean).join(" ") || `linha ${row.line}`;
    const base = known.group.indicators.find((item) => item.code === code);
    if (typed && (!code || !(base || ctx.indicatorCodes.has(code))))
      errors.push(`indicador ${typed} não existe no catálogo`);
    const key = `${year}|${code ?? ""}`;
    if (seen.has(key)) errors.push(`mesmo indicador da linha ${seen.get(key)}`);
    const current = known.group.plans.find((item) => item.startYear === year);
    const selected = current?.indicators.find((item) => item.code === code);
    const area = str(v, "area");
    if (area && !isIndicatorArea(area)) errors.push(`área ${area} não existe`);
    if (year && code && !selected) {
      const total = (added.get(year) ?? 0) + 1;
      added.set(year, total);
      if ((current?.indicators.length ?? 0) + total > MAX_PLAN_INDICATORS)
        errors.push(`o plano tem no máximo ${MAX_PLAN_INDICATORS} indicadores`);
    }
    if (errors.length || !year) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);
    const texts = code ? (ctx.indicatorTexts.get(code) ?? base) : undefined;
    const merged = {
      startYear: year,
      status: str(v, "status") ?? current?.status ?? null,
      code,
      area: code ? (area ?? selected?.area ?? texts?.area ?? null) : null,
      text: code ? (str(v, "text") ?? selected?.text ?? texts?.text ?? null) : null,
      answer: str(v, "answer") ?? selected?.answer ?? null,
      situation: str(v, "situation") ?? selected?.situation ?? null,
    };
    const changes: Change[] = [];
    const compare = compareInto(changes);
    if (current)
      compare(
        "situação do plano",
        showChoice(GROUP_PLAN_STATUS_CHOICES, current.status),
        showChoice(GROUP_PLAN_STATUS_CHOICES, merged.status),
      );
    if (selected) {
      compare("área", selected.area, merged.area);
      compare("indicador", selected.text, merged.text);
      compare("diagnóstico", showChoice(ANSWERS, selected.answer), showChoice(ANSWERS, merged.answer));
      compare("situação atual", selected.situation, merged.situation);
    }
    const fresh = !current || (!!code && !selected);
    if (current && current.status !== "rascunho" && (fresh || changes.length)) {
      plan.rows.push(errorRow(row, label, [LOCKED(year, current.status)]));
      continue;
    }
    ctx.groupPlanCodes.add(`${year}|${code ?? ""}`);
    const action = fresh ? "nova" : changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual") plan.payload.push({ line: row.line, ...merged });
  }
  return plan;
}

export function planGroupPlanGoals(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = knownOrErrors(file, ctx, plan);
  if (!known) return plan;
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const year = typeof v.startYear === "number" ? v.startYear : undefined;
    const id = str(v, "id") ?? null;
    const statement = str(v, "statement") ?? "";
    const label = plainStatement(statement).slice(0, 80) || `linha ${row.line}`;
    const current = known.group.plans.find((item) => item.startYear === year);
    const planned = [...ctx.groupPlanCodes].some((key) => key.startsWith(`${year}|`));
    if (year && !current && !planned) errors.push(`não há Plano de Grupo ${year}: envie plano-de-grupo.csv junto`);
    // sem id, a mesma meta do mesmo plano é reconhecida pelo enunciado
    const byId = known.group.plans
      .flatMap((item) => item.goals.map((goal) => ({ year: item.startYear, goal })))
      .find((item) => item.goal.id === id);
    if (byId && byId.year !== year) errors.push(`a meta é do Plano de Grupo ${byId.year}`);
    const goal =
      byId?.goal ?? (id ? undefined : current?.goals.find((item) => nameKey(item.statement) === nameKey(statement)));
    const key = id ?? goal?.id ?? `${year}|${nameKey(statement)}`;
    if (seen.has(key)) errors.push(`mesma meta da linha ${seen.get(key)}`);
    const codesText = str(v, "codes");
    const codes = codesText
      ? [...new Set(codesText.split(/[;,]/).filter((part) => part.trim()))].map((part) => {
          const code = codeOf(part);
          const inPlan =
            !!code &&
            (current?.indicators.some((item) => item.code === code) || ctx.groupPlanCodes.has(`${year}|${code}`));
          if (!inPlan) errors.push(`indicador ${part.trim()} não está no Plano de Grupo ${year ?? ""}`.trim());
          return code ?? "";
        })
      : (goal?.codes ?? []);
    if (!codes.length) errors.push("informe os indicadores da meta");
    const area = str(v, "area") ?? goal?.area ?? null;
    if (area && !known.tasks.areas.some((item) => nameKey(item.short) === nameKey(area)))
      errors.push(`área ${area} não existe`);
    const outcome = str(v, "outcome") ?? goal?.outcome ?? null;
    const dueYear = typeof v.dueYear === "number" ? v.dueYear : (goal?.dueYear ?? defaultDueYear(year ?? 0));
    if (year && (dueYear < year || dueYear > year + 10)) errors.push(`prazo ${dueYear}: use de ${year} a ${year + 10}`);
    const verification = str(v, "verification") ?? goal?.verification ?? null;
    const continues = str(v, "continues") ?? goal?.continues ?? null;
    const linked =
      continues &&
      (ctx.goalIds.has(continues) || known.group.plans.some((p) => p.goals.some((g) => g.id === continues)));
    if (continues && !linked) errors.push("a meta que esta continua não existe");
    if (errors.length || !year || !statement) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);
    const changes: Change[] = [];
    if (goal) {
      const compare = compareInto(changes);
      compare("meta", goal.statement, statement);
      compare("indicadores", goal.codes.join("; "), [...codes].sort().join("; "));
      compare("responsável", goal.area, area);
      compare("prazo", String(goal.dueYear), String(dueYear));
      compare("verificação", goal.verification, verification);
      compare("continua a meta", goal.continues, continues);
      compare("resultado", showChoice(GOAL_OUTCOME_CHOICES, goal.outcome), showChoice(GOAL_OUTCOME_CHOICES, outcome));
    }
    if (current && current.status !== "rascunho" && (!goal || changes.length)) {
      plan.rows.push(errorRow(row, label, [LOCKED(year, current.status)]));
      continue;
    }
    if (id) ctx.goalIds.add(id);
    const action = !goal ? "nova" : changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        id: id ?? goal?.id ?? null,
        startYear: year,
        statement,
        codes,
        area,
        outcome,
        dueYear,
        verification,
        continues,
      });
  }
  return plan;
}

export function planGroupPlanResults(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const known = knownOrErrors(file, ctx, plan);
  if (!known) return plan;
  const goals = new Map(known.group.plans.flatMap((item) => item.goals.map((goal) => [goal.id, goal])));
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const goalId = str(v, "goal") ?? "";
    const date = str(v, "date") ?? "";
    const result = str(v, "result") ?? "";
    const goal = goals.get(goalId);
    const label = [date, result].filter(Boolean).join(" ") || `linha ${row.line}`;
    if (goalId && !goal && !ctx.goalIds.has(goalId)) errors.push("a meta não existe: envie plano-metas.csv junto");
    const key = `${goalId}|${date}`;
    if (seen.has(key)) errors.push(`mesma meta e mesmo dia da linha ${seen.get(key)}`);
    if (errors.length) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);
    const current = goal?.results.find((item) => item.date === date);
    const comment = str(v, "comment") ?? current?.comment ?? null;
    const changes: Change[] = [];
    if (current) {
      const compare = compareInto(changes);
      compare("resultado", current.result, result);
      compare("comentário", current.comment, comment);
    }
    const action = !current ? "nova" : changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual") plan.payload.push({ line: row.line, goal: goalId, date, result, comment });
  }
  return plan;
}
