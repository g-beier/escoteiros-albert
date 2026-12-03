import { GestaoHeader } from "@/components/shell/gestao-header";
import { HomeLink, StatusPage } from "@/components/shell/status-page";
import { getSession } from "@/lib/server/session";

/**
 * `notFound()` nas telas comuns: material do Registro rápido excluído ou inativo, Usuários e Importar para quem não
 * administra nem edita nenhum módulo.
 */
export default async function NotFound() {
  const { member } = await getSession();
  return (
    <div className="shell">
      {member && <GestaoHeader current="" member={member} />}
      <StatusPage
        state="faltando"
        title="Página não encontrada"
        crumbs={[{ label: "Não encontrada" }]}
        description="O registro pode ter sido excluído ou desativado, ou esta tela pode não estar liberada para o seu acesso. Usuários e Importar só abrem para quem administra ou edita algum módulo."
        actions={<HomeLink primary />}
      />
    </div>
  );
}
