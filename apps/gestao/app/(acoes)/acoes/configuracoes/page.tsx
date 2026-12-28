import { redirect } from "next/navigation";
import { pageMember } from "@/lib/server/session";
import { permittedSettings } from "@/lib/tasks/access";

/** Abre a primeira aba permitida; sem nenhuma, volta para as Ações. */
export default async function SettingsPage() {
  const [first] = permittedSettings(await pageMember());
  redirect(first ? `/acoes/configuracoes/${first}` : "/acoes");
}
