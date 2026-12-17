import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PageBody, PageHeader } from "@geas/ui";
import { Badge } from "@geas/ui/components/badge";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { IconListCheck } from "@tabler/icons-react";
import { SectionCard } from "@geas/ui/components/section-card";
import { PopToc } from "@/components/pops/pop-toc";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { dateBR } from "@/lib/format";
import { POP_MODULE_LABELS, type PopMeta } from "@/lib/pops";
import { pageMember } from "@/lib/server/session";
import { getPop } from "@/lib/server/pops";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pop = await getPop((await params).slug);
  return { title: `${pop ? [pop.code, pop.title].filter(Boolean).join(" – ") : "Procedimento"} · GEAS Gestão` };
}

/**
 * Um POP: o Markdown de `content/pops/<slug>.md` renderizado no servidor (lib/pops.ts). Ficha (responsável, execução,
 * datas, aprovação) no cabeçalho; texto com índice "Nesta página" ao lado no desktop e "Ir para o passo…" no celular.
 */
export default async function PopPage({ params }: Props) {
  const member = await pageMember();
  const { slug } = await params;
  const pop = await getPop(slug);
  if (!pop) notFound();
  // índice só quando ajuda: textos curtos (até duas seções) dispensam
  const toc = pop.toc.length > 2 ? pop.toc : [];

  return (
    <div className="shell">
      <GestaoHeader current={`/pops/${slug}`} member={member} />
      {/* coluna única centrada: texto (35rem) + índice (16rem) */}
      <PageBody className="geas-pop-page mx-auto max-w-[calc(58rem+2rem)]">
        <PageHeader
          title={
            pop.code ? (
              <>
                <span className="num font-medium text-muted-foreground">{pop.code}</span>
                <span aria-hidden className="px-1.5 font-normal text-muted-foreground">
                  ·
                </span>
                {pop.title}
              </>
            ) : (
              pop.title
            )
          }
          crumbs={[{ label: "Procedimentos", href: "/pops" }, { label: pop.title }]}
          description={pop.summary}
          actions={
            pop.wizard && wizardAllowed(pop, member) ? (
              <Link href={pop.wizard} className={buttonVariants({ size: "lg" })}>
                <IconListCheck data-icon="inline-start" /> Iniciar assistente
              </Link>
            ) : undefined
          }
        >
          <PopFacts pop={pop} />
        </PageHeader>
        <SectionCard className="geas-pop-sheet grid lg:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="min-w-0 px-5 py-5 sm:px-8 sm:py-6">
            {toc.length > 0 && <PopToc items={toc} variant="inline" />}
            {/* HTML gerado do Markdown do repositório, sem HTML cru (renderPop) */}
            <article className="geas-prose" dangerouslySetInnerHTML={{ __html: pop.html }} />
          </div>
          {toc.length > 0 && <PopToc items={toc} variant="side" />}
        </SectionCard>
      </PageBody>
    </div>
  );
}

/** O assistente escreve no módulo do POP: só aparece para quem escreve nele. */
function wizardAllowed(pop: PopMeta, member: Awaited<ReturnType<typeof pageMember>>) {
  if (pop.module === "associados") return member.associates.canWrite;
  if (pop.module === "financeiro") return member.finance.canWrite;
  if (pop.module === "inventario") return member.inventory.canWrite;
  if (pop.module === "acoes") return member.tasks.canWrite;
  return true;
}

/** Ficha do procedimento: o que o .docx trazia no quadro do topo, sem repetir no texto. */
function PopFacts({ pop }: { pop: PopMeta }) {
  const facts: [string, ReactNode][] = [];
  if (pop.owner) facts.push(["Responsável", pop.owner]);
  if (pop.execution) facts.push(["Execução", pop.execution]);
  if (pop.local) facts.push(["Local", pop.local]);
  if (!pop.code) facts.push(["Módulo", POP_MODULE_LABELS[pop.module]]);
  if (pop.created)
    facts.push([
      "Criação",
      <span key="criacao" className="num">
        {dateBR(pop.created)}
      </span>,
    ]);
  if (pop.updated)
    facts.push([
      "Revisão",
      <span key="revisao" className="num">
        {dateBR(pop.updated)}
      </span>,
    ]);
  if (pop.code)
    facts.push([
      "Aprovação",
      pop.approved ? (
        <Badge variant="success">
          Aprovado em <span className="num">{dateBR(pop.approved)}</span>
        </Badge>
      ) : (
        <Badge variant="caution" title="Ainda não aprovado pela Diretoria de Grupo">
          Aguardando aprovação
        </Badge>
      ),
    ]);
  if (facts.length === 0 && !pop.references && !pop.glossary) return null;
  const refsLabel = pop.references && pop.glossary ? "Referências e siglas" : pop.references ? "Referências" : "Siglas";

  return (
    <div className="geas-pop-facts grid gap-3">
      {facts.length > 0 && (
        <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</dt>
              <dd className="m-0 mt-0.5 text-sm text-pretty">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(pop.references || pop.glossary) && (
        <details className="geas-pop-refs text-sm">
          <summary className="w-fit cursor-pointer font-medium text-muted-foreground hover:text-foreground">
            {refsLabel}
          </summary>
          <dl className="m-0 mt-2 grid max-w-[72ch] gap-2">
            {pop.references && (
              <div>
                <dt className="font-medium">Referências</dt>
                <dd className="m-0 text-pretty text-muted-foreground">{pop.references}</dd>
              </div>
            )}
            {pop.glossary && (
              <div>
                <dt className="font-medium">Siglas</dt>
                <dd className="m-0 text-pretty text-muted-foreground">{pop.glossary}</dd>
              </div>
            )}
          </dl>
        </details>
      )}
    </div>
  );
}
