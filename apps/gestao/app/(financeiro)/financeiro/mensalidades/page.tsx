import { redirect } from "next/navigation";
import { pageMember } from "@/lib/server/session";

/** Mensalidades abre na primeira aba permitida, mantendo os filtros (ano, seção, atrasados). */
export default async function FeesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([key, value]) => [value ?? []].flat().map((v) => [key, v])),
  ).toString();
  const { can } = await pageMember();
  const tab = can("mensalidades:ver") ? "controle" : "devedores";
  redirect(`/financeiro/mensalidades/${tab}${query ? `?${query}` : ""}`);
}
