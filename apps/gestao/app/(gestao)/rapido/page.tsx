import { Link } from "@geas/ui/components/link";
import { redirect } from "next/navigation";
import { IconChevronRight, IconCircleCheck } from "@tabler/icons-react";
import { PageBody, PageHeader } from "@geas/ui";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { cn } from "@geas/ui/lib/utils";
import { ClearParams } from "@/components/shell/clear-params";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { QuickSearch } from "@/components/shell/quick-search";
import { SearchResults } from "@/components/shell/search-results";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { ATTACHMENTS_ENABLED } from "@/lib/features";
import { QUICK_DONE, isQuickDone, type QuickDone } from "@/lib/quick";
import { searchAll } from "@/lib/server/search";
import { canListAssociates } from "@/lib/associates/access";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Registro rápido" };

const UUID = /^[0-9a-f-]{36}$/i;

/** Link do aviso de confirmação: abrir o que acabou de ser registrado. */
function doneLink(kind: QuickDone, id: string | undefined) {
  if (!id || !UUID.test(id)) return null;
  if (kind === "lancamento") return { href: `/financeiro/lancamentos/${id}`, label: "Abrir o lançamento" };
  if (kind === "associado") return { href: `/associados/${id}`, label: "Abrir o cadastro" };
  return { href: `/rapido/inventario/${id}`, label: "Outra ação neste material" };
}

const BIG_LINK = "flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-muted";

/**
 * Registro rápido (celular), comum aos módulos. No topo, uma busca só: materiais (para quem registra no Inventário:
 * abre as ações do material) e associados (para quem vê o Associados: abre o cadastro). Embaixo, "Registrar":
 * lançamento financeiro, associado novo e material novo, cada um para quem registra no módulo. Tudo o que for
 * registrado aqui fica para revisar na lista do módulo.
 */
export default async function QuickHome({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; feito?: string; id?: string }>;
}) {
  const { q = "", feito, id } = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const can = {
    financeiro: member.can("financeiro:lancar"),
    inventario: member.can("inventario:movimentar"),
    material: member.can("inventario:editar-materiais"),
    associados: member.can("associados:editar-cadastro"),
    acoes: member.can("acoes:marcar-minhas"),
    frequencia: member.can("frequencia:lancar"),
  };
  const canForecast = !!member.associateId || member.can("presenca:responder-por-outros");
  if (!can.financeiro && !can.inventario && !can.associados && !can.acoes && !can.frequencia && !canForecast)
    redirect("/");
  const find = { materiais: can.inventario, associados: canListAssociates(member) };
  const found = await searchAll(member.db, member.groupId, q, {
    materials: find.materiais,
    associates: find.associados,
  });
  const search = found.search;
  // o rótulo (aria-label) diz o que se busca; o exemplo é curto para caber no celular
  const placeholder = find.materiais ? "Nome, etiqueta, família…" : "Nome ou apelido";
  const done = isQuickDone(feito) ? feito : null;
  const link = done && doneLink(done, id);

  return (
    <div className="shell">
      <GestaoHeader current="/rapido" member={member} />
      <PageBody width="compact">
        <PageHeader
          title="Registro rápido"
          crumbs={[{ label: "Registro rápido" }]}
          description="Para usar no celular, na hora. O que você registra aqui já vale e fica marcado para revisão no módulo."
        />
        {done && (
          <p role="status" className="m-0 flex flex-wrap items-center gap-2 surface px-4 py-3 text-sm">
            <ClearParams names={["feito", "id"]} />
            <IconCircleCheck className="size-5 shrink-0 text-success" aria-hidden />
            <span className="flex-1">{QUICK_DONE[done]}. Fica para revisar.</span>
            {link && (
              <Link href={link.href} className="text-xs font-semibold text-primary hover:underline">
                {link.label}
              </Link>
            )}
          </p>
        )}

        {(find.materiais || find.associados) && (
          <section aria-labelledby="quick-search" className="grid gap-3">
            <h2 id="quick-search" className="m-0 text-sm font-semibold">
              Buscar
            </h2>
            <QuickSearch
              defaultValue={search}
              label={
                find.materiais && find.associados
                  ? "Buscar material ou associado"
                  : find.materiais
                    ? "Buscar material"
                    : "Buscar associado"
              }
              placeholder={placeholder}
            />
            <SearchResults
              found={found}
              materialHref={(materialId) => `/rapido/inventario/${materialId}`}
              withdrawHref={(materialId) => `/rapido/inventario/${materialId}?acao=retirar`}
              empty={can.material ? " ou cadastre um material novo abaixo" : undefined}
            />
          </section>
        )}

        <SectionCard>
          <SectionHeader title="Registrar" />
          <ul className="m-0 list-none p-0">
            {can.financeiro && (
              <RegisterLink
                href="/rapido/lancamento"
                title="Lançamento financeiro"
                text={`Receita ou despesa${ATTACHMENTS_ENABLED ? ", com foto do comprovante" : ""}.`}
              />
            )}
            {can.associados && (
              <RegisterLink
                href="/rapido/associado"
                title="Novo associado"
                text="Nome, ramo e datas; quem revisa completa."
              />
            )}
            {canForecast && (
              <RegisterLink href="/rapido/presenca" title="Previsão de presença" text="Responda se vai à atividade." />
            )}
            {can.frequencia && (
              <RegisterLink
                href="/rapido/frequencia"
                title="Frequência dos jovens"
                text="A chamada do sábado, seção por seção."
              />
            )}
            {can.inventario && find.materiais && (
              <li className="border-t first:border-t-0">
                <label htmlFor="q" className={cn(BIG_LINK, "cursor-pointer")}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">Retirada ou consumo de material</span>
                    <span className="block text-xs text-muted-foreground">
                      Busque o material acima e toque em Retirar.
                    </span>
                  </span>
                  <IconChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </label>
              </li>
            )}
            {can.material && (
              <RegisterLink
                href="/rapido/inventario/novo"
                title="Novo material"
                text="Cadastro com a primeira entrada; para um material que já existe, busque acima."
              />
            )}
            {can.acoes && (
              <RegisterLink
                href="/acoes/mes"
                title="Acompanhamento das ações"
                text="Marque o que foi feito no mês; sem sinal, a marca vai para a fila."
              />
            )}
          </ul>
        </SectionCard>
      </PageBody>
    </div>
  );
}

function RegisterLink({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <li className="border-t first:border-t-0">
      <Link href={href} className={BIG_LINK}>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="block text-xs text-muted-foreground">{text}</span>
        </span>
        <IconChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
