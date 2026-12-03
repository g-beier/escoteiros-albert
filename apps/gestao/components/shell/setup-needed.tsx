import { Button } from "@geas/ui/components/button";
import { logout } from "@/app/(gestao)/login/actions";
import { StatusPage } from "@/components/shell/status-page";

/**
 * Conta autenticada sem grupo: saiu do último grupo (o administrador tirou o acesso a todos os módulos) ou o banco
 * ainda não tem grupo. Diz qual conta entrou, para quem usa mais de um e-mail Google, e deixa sair para trocar.
 */
export function SetupNeeded({ email }: { email: string }) {
  return (
    <StatusPage
      state="de-fora"
      title="Seu acesso ao Gestão não está liberado"
      description={
        <>
          Você entrou como <strong className="text-foreground">{email}</strong>, mas este e-mail não tem acesso a nenhum
          módulo do grupo. Se usa outro e-mail Google, saia e entre com ele; senão, peça a um administrador do Gestão
          para liberar este em Usuários.
          {process.env.NODE_ENV !== "production" && (
            <>
              {" "}
              Banco local sem grupo: rode <code>npm run infra:reset</code> (cria o grupo e o administrador).
            </>
          )}
        </>
      }
      actions={
        <form action={logout}>
          <Button type="submit" size="lg">
            Sair e entrar com outro e-mail
          </Button>
        </form>
      }
    />
  );
}
