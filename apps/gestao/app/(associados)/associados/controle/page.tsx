import { EmptyState } from "@geas/ui/components/empty-state";
import { buttonVariants } from "@geas/ui/components/button";
import { upperCaseName } from "@geas/ui/lib/text";
import { cookies } from "next/headers";
import { Link } from "@geas/ui/components/link";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { pendingRegistrationReviews } from "@/lib/server/associates/registration-reviews";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/associates/app-header";
import { ProvisionalBadge } from "@/components/associates/provisional-badge";
import { ReportsDialog } from "@/components/associates/reports-dialog";
import { ControlFilters } from "@/components/associates/control-filters";
import { ControlLegend, ControlMatrix, type MatrixRow } from "@/components/associates/control-matrix";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { provisionalState } from "@/lib/associates/alerts";
import { matchesQuery } from "@/lib/associates/list";
import { controlBlocks } from "@/lib/associates/control-rows";
import {
  audienceFromSlug,
  audienceLabels,
  audienceSlugs,
  filterBlocks,
  hiddenDirectorates,
  hiddenParam,
  MATRIX_AUDIENCES,
  matrixGroups,
  pendingCount,
  relativesOnce,
  rowHasPending,
  statusMap,
} from "@/lib/associates/controls";
import { branchLabels, todayISO } from "@/lib/associates/model";
import * as associatesData from "@/lib/server/associates/associates";
import * as controls from "@/lib/server/associates/controls";
import * as functionsData from "@/lib/server/associates/functions";
import * as relativesData from "@/lib/server/associates/relatives";
import { NAME_WIDTH_COOKIES, nameWidthOf } from "@/lib/column-width";
import { pageSession } from "@/lib/server/session";

type Search = { publico?: string; q?: string; pendencias?: string; desligados?: string; ocultar?: string };

/**
 * Controle de dados pessoais (Doc 22): uma só matriz pessoa × item, com as diretorias em sequência (Métodos
 * Educativos, Administrativa, Financeira, Comunicação), para um público (abas Jovens | Adultos). Linhas = associados
 * ativos do público (e, com "Incluir desligados", os desligados com registro, para ver o que falta remover); na aba
 * Jovens, cada jovem tem logo abaixo as linhas dos seus familiares (menos quem também é associado ativo: os itens
 * dele ficam na linha de adulto); o familiar compartilhado aparece uma vez só, sob o jovem de quem é responsável
 * legal (depois mãe/pai, depois o primeiro da lista). Colunas = itens ativos do público (Jovens:
 * também os de familiar), agrupados por diretoria; `?ocultar=` esconde diretorias.
 */
export default async function ControlPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const today = todayISO();
  const nameWidth = nameWidthOf((await cookies()).get(NAME_WIDTH_COOKIES.controle)?.value);
  const audience = audienceFromSlug(search.publico);
  const hidden = hiddenDirectorates(search.ocultar);

  const [allItems, associates, functions, statuses, links, renewalReviews] = await Promise.all([
    controls.items(db, groupId),
    associatesData.list(db, groupId),
    functionsData.list(db, groupId),
    controls.statuses(db, groupId),
    audience === "jovem" ? relativesData.links(db, groupId) : Promise.resolve([]),
    pendingRegistrationReviews(db, groupId),
  ]);
  // Registro provisório: jovens ficam fora da matriz até o definitivo; os adultos estão nela. Os dois aparecem num
  // cartão próprio com o prazo de 30 dias, para o controle saber quem ainda precisa do registro definitivo.
  const provisional = associates
    .filter((a) => (a.branch === "adulto") === (audience === "adulto"))
    .flatMap((a) => {
      const state = provisionalState(a, today);
      return state ? [{ associate: a, state }] : [];
    })
    .sort(
      (a, b) => a.state.dueOn.localeCompare(b.state.dueOn) || a.associate.name.localeCompare(b.associate.name, "pt-BR"),
    );
  const groups = matrixGroups(allItems, audience, hidden);
  const items = groups.flatMap((group) => group.items);
  const map = statusMap(statuses);
  const itemIds = new Set(items.map((item) => item.id));
  const withRecord = new Set(
    statuses.flatMap((row) => (row.associate_id && itemIds.has(row.item_id) ? [row.associate_id] : [])),
  );
  // casa de cada familiar na ordem da lista inteira (antes dos filtros): legal, depois mãe/pai, depois o primeiro
  const { blocks, homes } = controlBlocks({
    associates,
    functions,
    links,
    audience,
    today,
    include: (p) => p.active || (search.desligados === "1" && withRecord.has(p.id)),
  });
  const pendingCells = pendingCount(
    blocks.flatMap((b) => [b.person, ...b.relatives]),
    items,
    map,
  );
  const pendingOnly = search.pendencias === "1";
  // filtra e só então tira o familiar repetido (fica sob o primeiro irmão mostrado); com "só pendências", sai o
  // irmão que só entrava pela pendência do familiar já mostrado acima
  const shown = relativesOnce(
    filterBlocks(blocks, items, map, { matches: (name) => matchesQuery(name, search.q), pendingOnly }),
    homes,
  ).filter((b) => !pendingOnly || [b.person, ...b.relatives].some((p) => rowHasPending(p, items, map)));
  const people: MatrixRow[] = shown.flatMap(({ person, relatives }) => [
    { key: person.id, person },
    ...relatives.map((relative) => ({ key: `${person.id}:r:${relative.id}`, person: relative, parent: person.name })),
  ]);
  const shownIds = new Set(shown.map((b) => b.person.id));
  const shownRelatives = new Set(shown.flatMap((b) => b.relatives.map((r) => r.id)));
  const rows = statuses.filter(
    (row) =>
      itemIds.has(row.item_id) &&
      (row.associate_id
        ? shownIds.has(row.associate_id)
        : row.relative_id !== null && shownRelatives.has(row.relative_id)),
  );

  // Abas de público mantêm os outros filtros.
  const hrefFor = (slug: string) => {
    const next = new URLSearchParams(
      Object.entries(search).filter(([key, value]) => key !== "publico" && typeof value === "string" && value) as [
        string,
        string,
      ][],
    );
    next.set("publico", slug);
    return `/associados/controle?${next}`;
  };
  const tabs = MATRIX_AUDIENCES.map((a) => ({
    href: hrefFor(audienceSlugs[a]),
    label: audienceLabels[a],
    active: a === audience,
  }));
  const canEdit = member.associates.canWrite;
  // PDFs com as mesmas diretorias ocultas da tela (os dois públicos, sempre só os ativos)
  const pdfQuery = hidden.length ? `ocultar=${hiddenParam(hidden)}` : "";

  const audienceText = audienceLabels[audience].toLowerCase();

  return (
    <div className="shell">
      <AppHeader current="/associados/controle" member={member} />
      <PageBody>
        <PageHeader
          title="Controle de dados"
          crumbs={[{ label: "Associados", href: "/associados" }, { label: "Controle de dados" }]}
          tabs={<SectionTabs label="Público" tabs={tabs} />}
          actions={
            <ReportsDialog
              context={
                hidden.length
                  ? Object.fromEntries(
                      ["doc-22", "pendencias"].map((slug) => [
                        slug,
                        { query: pdfQuery, note: "Nesta tela: sem as diretorias ocultas." },
                      ]),
                    )
                  : {}
              }
            />
          }
          description={
            <>
              Acompanhamento dos registros individuais (Paxtu, fichas, canais):{" "}
              {canEdit ? "clique numa célula para registrar a situação." : "seu acesso é de Consulta: só vê."}{" "}
              <strong className="num">{pendingCells}</strong> {pendingCells === 1 ? "pendência" : "pendências"} de{" "}
              {audienceText}
              {audience === "jovem" && " e familiares"} ativos{hidden.length ? " nas diretorias mostradas" : ""}.
            </>
          }
        >
          <ControlFilters hidden={hidden} />
        </PageHeader>
        {renewalReviews.length > 0 && (
          <SectionCard>
            <SectionHeader title="Renovações para revisar" />
            <ul className="grid gap-1 px-4 py-3 text-sm">
              {renewalReviews.map((review) => (
                <li key={review.associateId}>
                  <Link href={`/associados/${review.associateId}#registration-review-title`} className="text-primary">
                    {upperCaseName(review.name)}
                  </Link>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}
        {provisional.length > 0 && (
          <SectionCard>
            <SectionHeader
              title="Registro provisório"
              description={
                audience === "jovem"
                  ? "Estes jovens ainda não aparecem na matriz: entram nela quando o cadastro passa a registro definitivo."
                  : "Adultos com registro provisório: o definitivo precisa sair antes do prazo."
              }
            />
            <ul className="grid px-4 py-2 text-sm">
              {provisional.map(({ associate, state }) => (
                <li
                  key={associate.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t py-1.5 first:border-t-0"
                >
                  <Link href={`/associados/${associate.id}`} className="font-medium text-primary hover:underline">
                    {upperCaseName(associate.name)}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {associate.section ?? branchLabels[associate.branch]}
                  </span>
                  <ProvisionalBadge state={state} />
                </li>
              ))}
            </ul>
          </SectionCard>
        )}
        <SectionCard className="min-w-0">
          {items.length === 0 ? (
            <EmptyState
              title={`Nenhum item ativo para ${audienceText}${hidden.length ? " nas diretorias mostradas" : ""}.`}
              action={
                <Link href="/associados/configuracoes/itens" className={buttonVariants({ variant: "outline" })}>
                  Ver os itens de controle
                </Link>
              }
            />
          ) : shown.length === 0 ? (
            <EmptyState
              title={search.pendencias === "1" ? "Nenhuma pendência." : "Nenhum associado neste público."}
              description={search.q ? "Tente outro nome ou limpe a busca." : undefined}
            />
          ) : (
            <ControlMatrix
              groups={groups}
              people={people}
              rows={rows}
              canEdit={canEdit}
              canStandardize={member.associates.canReview}
              today={today}
              caption={`Controle de dados: ${audienceLabels[audience]}`}
              nameWidth={nameWidth}
            />
          )}
          <ControlLegend />
        </SectionCard>
      </PageBody>
    </div>
  );
}
