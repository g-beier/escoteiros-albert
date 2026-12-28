import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import type { ReactNode } from "react";
import { PageBody, PageHeader } from "@geas/ui";
import { Badge } from "@geas/ui/components/badge";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { IconListCheck } from "@tabler/icons-react";
import { WikiArticle } from "@/components/wiki/wiki-article";
import { WikiToc } from "@/components/wiki/wiki-toc";
import { HELP_PATH, POPS_PATH, helpArticlePath, PROCEDURES_SECTION } from "@/lib/ajuda";
import { dateBR } from "@/lib/format";
import { helpSectionLabel, helpSectionOf, type PopMeta } from "@/lib/pops";
import { pageMember } from "@/lib/server/session";
import { getHelpArticle } from "@/lib/server/pops";

type Props = { params: Promise<{ secao: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { secao, slug } = await params;
  const pop = await getHelpArticle(secao, slug);
  return { title: `${pop ? [pop.code, pop.title].filter(Boolean).join(" – ") : "Artigo"} · GEAS Gestão` };
}

/** Artigo da Ajuda com um índice lateral e, nos POPs, a ficha do procedimento. */
export default async function HelpArticlePage({ params }: Props) {
  const member = await pageMember();
  const { secao, slug } = await params;
  const pop = await getHelpArticle(secao, slug);
  if (!pop) notFound();
  const toc = pop.toc;
  const section = helpSectionOf(pop);
  if (secao === "pops" && section !== PROCEDURES_SECTION) {
    permanentRedirect(helpArticlePath(section, slug));
  }
  const sectionHref = section === PROCEDURES_SECTION ? POPS_PATH : `${HELP_PATH}#${section}`;

  return (
    <PageBody
      className={`geas-wiki-article min-w-0 !px-0 lg:!px-6 xl:!px-8 ${toc.length ? "xl:grid-cols-[minmax(0,1fr)_clamp(10rem,15vw,14rem)] xl:gap-6" : ""}`}
    >
      <div className="mx-auto w-full max-w-[52rem] min-w-0">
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
          crumbs={[
            { label: "Ajuda", href: HELP_PATH },
            { label: helpSectionLabel(section), href: sectionHref },
            { label: pop.title },
          ]}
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
        {toc.length > 0 && <WikiToc items={toc} variant="inline" />}
        {/* HTML gerado do Markdown do repositório, sem HTML cru (renderPop) */}
        <WikiArticle html={pop.html} />
      </div>
      {toc.length > 0 && <WikiToc items={toc} variant="side" />}
    </PageBody>
  );
}

/** O botão depende da permissão no módulo de destino do assistente. */
function wizardAllowed(pop: PopMeta, member: Awaited<ReturnType<typeof pageMember>>) {
  const destination = pop.wizard?.split("/")[1];
  if (destination === "associados")
    return member.can(pop.wizard?.includes("/inscricao") ? "associados:inscrever" : "associados:movimentar");
  if (destination === "financeiro") return member.can("financeiro:lancar");
  if (destination === "inventario") return member.can("inventario:editar-materiais");
  if (destination === "acoes") return member.can("acoes:criar");
  return false;
}

/** Ficha do procedimento: o que o .docx trazia no quadro do topo, sem repetir no texto. */
function PopFacts({ pop }: { pop: PopMeta }) {
  const facts: [string, ReactNode][] = [];
  if (pop.owner) facts.push(["Responsável", pop.owner]);
  if (pop.execution) facts.push(["Execução", pop.execution]);
  if (pop.local) facts.push(["Local", pop.local]);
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
    <div className="geas-pop-facts mt-5 grid gap-3 border-y py-4">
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
