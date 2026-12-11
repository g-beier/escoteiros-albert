import { redirect } from "next/navigation";

/** A frequência abre na grade dos jovens, mantendo o ano. */
export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const { ano } = await searchParams;
  redirect(`/associados/frequencia/jovens${ano ? `?ano=${encodeURIComponent(ano)}` : ""}`);
}
