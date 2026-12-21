import { HELP_PATH } from "@/lib/ajuda";
import { Link } from "@geas/ui/components/link";
import { buttonVariants } from "@geas/ui/components/button";
import { HomeLink, StatusPage } from "@/components/shell/status-page";

/** Artigo que não existe (endereço errado, renomeado ou retirado da lista). */
export default function HelpArticleNotFound() {
  return (
    <StatusPage
      state="faltando"
      title="Artigo não encontrado"
      crumbs={[{ label: "Ajuda", href: HELP_PATH }, { label: "Não encontrado" }]}
      description="Este artigo não existe ou foi retirado da lista. Confira o endereço ou use a navegação da Ajuda."
      actions={
        <>
          <HomeLink />
          <Link href={HELP_PATH} className={buttonVariants({ size: "lg" })}>
            Abrir a Ajuda
          </Link>
        </>
      }
    />
  );
}
