import { EmptyState } from "@geas/ui/components/empty-state";
import { PageBody, PageHeader } from "@geas/ui";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { pageSession } from "@/lib/server/session";

/**
 * Previsão de presença (tela comum, fora dos módulos): a mesma grade da Frequência dos adultos, em que cada adulto
 * responde se vai a cada lançamento. Por enquanto só o lugar da tela; o plano está em TODO.md, "Previsão de presença".
 */
export default async function ForecastPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  return (
    <div className="shell">
      <GestaoHeader current="/presenca" member={member} />
      <PageBody>
        <PageHeader
          title="Previsão de presença"
          crumbs={[{ label: "Previsão de presença" }]}
          description="Quem pretende ir a cada atividade do grupo: sábados, CDE, reuniões e cursos."
        />
        <div className="surface">
          <EmptyState
            title="Em construção"
            description="Aqui cada adulto vai responder SIM, NÃO ou – para as atividades lançadas na Frequência dos adultos."
          />
        </div>
      </PageBody>
    </div>
  );
}
