import { Link } from "@geas/ui/components/link";
import { buttonVariants } from "@geas/ui/components/button";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { HomeLink, StatusPage } from "@/components/shell/status-page";
import { getSession } from "@/lib/server/session";

/** Procedimento que não existe (endereço errado, renomeado ou retirado da lista). */
export default async function PopNotFound() {
  const { member } = await getSession();
  return (
    <div className="shell">
      {member && <GestaoHeader current="/pops" member={member} />}
      <StatusPage
        state="faltando"
        title="Procedimento não encontrado"
        crumbs={[{ label: "Procedimentos", href: "/pops" }, { label: "Não encontrado" }]}
        description="Este procedimento não existe ou foi retirado da lista. Confira o endereço ou procure na lista de procedimentos."
        actions={
          <>
            <HomeLink />
            <Link href="/pops" className={buttonVariants({ size: "lg" })}>
              Ver todos os procedimentos
            </Link>
          </>
        }
      />
    </div>
  );
}
