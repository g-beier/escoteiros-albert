import { redirect } from "next/navigation";
import { entriesPath, listQuery } from "@/lib/finance/entries";
import { pageMember } from "@/lib/server/session";
import type { RawSearchParams } from "@/lib/finance/filters";

/** Lançamentos abre em Movimentações, mantendo os filtros. */
export default async function LancamentosPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  if (!(await pageMember()).can("financeiro:ver-lancamentos")) redirect("/financeiro/lancamentos/realizado");
  redirect(entriesPath("movimentacoes", listQuery(await searchParams)));
}
