import { redirect } from "next/navigation";
import { pageMember } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import { monthSlug } from "@/lib/tasks/dates";
import { defaultMonth } from "@/lib/tasks/periods";

/** Sem mês: o atual (dentro do plano escolhido; em dezembro, a transição para o plano do ano seguinte). */
export default async function MonthIndex({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const { ano } = await searchParams;
  const member = await pageMember();
  const ctx = await tasksContext(member, ano);
  const month = ctx.plan ? defaultMonth(ctx.plan, ctx.today) : `${ctx.today.slice(0, 7)}-01`;
  redirect(`/acoes/mes/${monthSlug(month)}${ano && ctx.plan ? `?ano=${ctx.plan.year}` : ""}`);
}
