import { AppHeader } from "@/components/finance/app-header";
import { ModuleNotFound } from "@/components/shell/status-page";
import { getSession } from "@/lib/server/session";

/** `notFound()` numa tela do Financeiro (registro excluído, endereço errado ou tela fora do papel): com o cabeçalho do módulo. */
export default async function NotFound() {
  const { member } = await getSession();
  return (
    <div className="shell">
      {member && <AppHeader current="" member={member} />}
      <ModuleNotFound module="financeiro" />
    </div>
  );
}
