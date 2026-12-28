import { redirect } from "next/navigation";
import { permittedSettings } from "@/lib/finance/access";
import { pageMember } from "@/lib/server/session";

/** Configurações abre na primeira aba que a pessoa pode mudar. */
export default async function SettingsIndexPage() {
  const [first] = permittedSettings(await pageMember());
  redirect(first ? `/financeiro/configuracoes/${first}` : "/financeiro");
}
