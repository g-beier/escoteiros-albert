import { redirect } from "next/navigation";
import { pageMember } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import { monthSlug } from "@/lib/tasks/dates";
import * as tasksData from "@/lib/server/tasks/tasks";
import { monthsWithActions } from "@/lib/tasks/monthly";
import { defaultMonth } from "@/lib/tasks/periods";

/** Abre o mês civil atual com ações, o próximo disponível ou o último mês com ações. */
export default async function MonthIndex({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string; minhas?: string; agrupar?: string; q?: string }>;
}) {
  const { ano, minhas, agrupar, q } = await searchParams;
  const member = await pageMember();
  const ctx = await tasksContext(member, ano);
  const today = `${ctx.today.slice(0, 7)}-01`;
  const [tasks, checks] = ctx.plans.length
    ? await Promise.all([tasksData.list(member.db, member.groupId), tasksData.checks(member.db, member.groupId, {})])
    : [[], []];
  const months = monthsWithActions(tasks, checks, ctx.plans);
  const target = ano && ctx.plan ? defaultMonth(ctx.plan, ctx.today) : today;
  const month = months.find((candidate) => candidate >= target) ?? months.at(-1) ?? target;
  const query = new URLSearchParams();
  if (minhas === "1") query.set("minhas", minhas);
  if (agrupar === "tipo" || agrupar === "responsavel") query.set("agrupar", agrupar);
  if (q?.trim()) query.set("q", q.trim());
  redirect(`/acoes/mes/${monthSlug(month)}${query.size ? `?${query}` : ""}`);
}
