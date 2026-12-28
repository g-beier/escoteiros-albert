import { redirect } from "next/navigation";
import { permittedSettings } from "@/lib/inventory/access";
import { pageMember } from "@/lib/server/session";

/** Primeira aba que a pessoa abre. */
export default async function SettingsPage() {
  const [tab] = permittedSettings(await pageMember());
  redirect(tab ? `/inventario/configuracoes/${tab}` : "/inventario");
}
