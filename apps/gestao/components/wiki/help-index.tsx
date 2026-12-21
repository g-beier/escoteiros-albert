import { IconChevronRight } from "@tabler/icons-react";
import { PageBody, PageHeader } from "@geas/ui";
import { Link } from "@geas/ui/components/link";
import { HELP_PATH, POPS_PATH, PROCEDURES_SECTION, helpArticlePath } from "@/lib/ajuda";
import { listHelpSections } from "@/lib/server/pops";

export async function HelpIndex({ proceduresOnly = false }: { proceduresOnly?: boolean }) {
  const sections = (await listHelpSections()).filter(({ id }) => !proceduresOnly || id === PROCEDURES_SECTION);

  return (
    <PageBody width="narrow" className="geas-wiki-index">
      <PageHeader
        title={proceduresOnly ? "Procedimentos (POPs)" : "Ajuda"}
        description={proceduresOnly ? undefined : "Procedimentos do Grupo e documentação dos módulos do Gestão."}
        crumbs={proceduresOnly ? [{ label: "Ajuda", href: HELP_PATH }, { label: "Procedimentos (POPs)" }] : undefined}
      />
      {sections.length === 0 ? (
        <p className="mt-6 text-muted-foreground">Nenhum artigo publicado.</p>
      ) : (
        <div className="border-t">
          {sections.map(({ id, title, items }) => (
            <section
              key={id}
              id={id}
              aria-labelledby={`pasta-${id}`}
              className={
                proceduresOnly
                  ? "py-4"
                  : "geas-wiki-index-section grid items-baseline gap-x-8 border-b py-5 md:grid-cols-[12rem_minmax(0,1fr)]"
              }
            >
              <h2
                id={`pasta-${id}`}
                className={proceduresOnly ? "sr-only" : "m-0 py-2 text-lg font-semibold tracking-tight"}
              >
                {id === PROCEDURES_SECTION && !proceduresOnly ? <Link href={POPS_PATH}>{title}</Link> : title}
              </h2>
              <ul className="m-0 list-none p-0">
                {items.map(({ slug, code, title, summary }) => (
                  <li key={slug}>
                    <Link
                      href={helpArticlePath(id, slug)}
                      className="geas-wiki-index-link group grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-md px-3 py-2"
                    >
                      <span className="font-medium">
                        {code && <span className="num text-muted-foreground">{code} · </span>}
                        {title}
                      </span>
                      <IconChevronRight
                        size={16}
                        className="mt-1 text-muted-foreground group-hover:text-primary"
                        aria-hidden
                      />
                      {summary && <span className="text-sm leading-snug text-muted-foreground">{summary}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </PageBody>
  );
}
