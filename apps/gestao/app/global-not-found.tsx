import { AppBrand, AppHeader } from "@geas/ui";
import type { Metadata } from "next";
import { RootHtml } from "@/components/shell/root-layout";
import { HomeLink, StatusPage } from "@/components/shell/status-page";
import "./globals.css";

export const metadata: Metadata = {
  title: "Página não encontrada · GEAS Gestão",
  robots: { index: false, follow: false },
};

/**
 * 404 de URL sem rota: com vários layouts raiz (um por módulo) não há um layout comum para o not-found. O Next
 * responde esta página sem passar por layout nem sessão: o cabeçalho leva só a marca (sem módulos nem conta).
 */
export default function GlobalNotFound() {
  return (
    <RootHtml module="gestao">
      <div className="shell">
        <AppHeader brand={<AppBrand current="gestao" currentHref="/" homeHref="/" />} navigation={[]} account={null} />
        <StatusPage
          state="faltando"
          title="Página não encontrada"
          description="Este endereço não existe no Gestão: pode ter sido digitado errado ou vir de um link antigo. Pelo Início você chega a todos os módulos do seu acesso."
          actions={<HomeLink primary />}
        />
      </div>
    </RootHtml>
  );
}
