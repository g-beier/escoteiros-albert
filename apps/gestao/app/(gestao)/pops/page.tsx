import type { Metadata } from "next";
import { Link } from "@geas/ui/components/link";
import { Badge } from "@geas/ui/components/badge";
import { PageBody, PageHeader } from "@geas/ui";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { dateBR } from "@/lib/format";
import { POP_MODULE_LABELS, type PopMeta } from "@/lib/pops";
import { pageMember } from "@/lib/server/session";
import { listPops } from "@/lib/server/pops";

export const metadata: Metadata = { title: "Procedimentos · GEAS Gestão" };

/**
 * Procedimentos, para todo membro do grupo (menu da conta › Ajuda): primeiro os POPs do grupo (numerados, aprovados
 * pela Diretoria), depois os guias de uso do Gestão.
 */
export default async function PopsPage() {
  const member = await pageMember();
  const pops = await listPops();
  const sections = [
    {
      id: "pops-grupo",
      title: "Procedimentos do grupo",
      description: "POPs numerados, aprovados pela Diretoria de Grupo.",
      items: pops.filter((pop) => pop.code),
    },
    {
      id: "pops-guias",
      title: "Guias do Gestão",
      description: "Como fazer tarefas no app.",
      items: pops.filter((pop) => !pop.code),
    },
  ].filter((section) => section.items.length > 0);

  return (
    <div className="shell">
      <GestaoHeader current="/pops" member={member} />
      <PageBody>
        <PageHeader
          title="Procedimentos"
          crumbs={[{ label: "Procedimentos" }]}
          description="Procedimentos operacionais padrão (POPs): o passo a passo combinado para as tarefas do grupo."
        />
        {sections.length === 0 ? (
          <p className="m-0 text-sm text-muted-foreground">
            Nenhum procedimento publicado ainda. Para propor um, fale com a Diretoria.
          </p>
        ) : (
          sections.map((section) => (
            <SectionCard key={section.id} aria-labelledby={section.id}>
              <SectionHeader title={section.title} titleId={section.id} description={section.description} />
              <ul className="m-0 list-none divide-y p-0">
                {section.items.map((pop) => (
                  <PopItem key={pop.slug} pop={pop} />
                ))}
              </ul>
            </SectionCard>
          ))
        )}
      </PageBody>
    </div>
  );
}

function PopItem({ pop }: { pop: PopMeta }) {
  const meta = [pop.owner && `Responsável: ${pop.owner}`, !pop.code && POP_MODULE_LABELS[pop.module]].filter(Boolean);
  return (
    <li>
      <Link
        href={`/pops/${pop.slug}`}
        className="group block px-4 py-3 hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {pop.code && <span className="num text-sm font-medium text-muted-foreground">{pop.code}</span>}
          <span className="font-medium underline-offset-2 group-hover:underline">{pop.title}</span>
          {pop.code &&
            (pop.approved ? (
              <Badge variant="success">
                Aprovado em <span className="num">{dateBR(pop.approved)}</span>
              </Badge>
            ) : (
              <Badge variant="caution">Aguardando aprovação</Badge>
            ))}
        </span>
        {pop.summary && <span className="mt-0.5 block text-sm text-pretty text-muted-foreground">{pop.summary}</span>}
        {meta.length > 0 && <span className="mt-1 block text-xs text-muted-foreground">{meta.join(" · ")}</span>}
      </Link>
    </li>
  );
}
