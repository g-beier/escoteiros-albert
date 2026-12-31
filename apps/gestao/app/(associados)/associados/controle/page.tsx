import { canStandardizeControls } from "@/lib/associates/access";
import { permittedReports } from "@/lib/associates/reports";
import { redirect } from "next/navigation";
import { EmptyState } from "@geas/ui/components/empty-state";
import { buttonVariants } from "@geas/ui/components/button";
import { upperCaseName } from "@geas/ui/lib/text";
import { cookies } from "next/headers";
import { Link } from "@geas/ui/components/link";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { IconAlertCircle, IconHourglassLow } from "@tabler/icons-react";
import { pendingRegistrationReviews } from "@/lib/server/associates/registration-reviews";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/associates/app-header";
import { ReportsDialog } from "@/components/associates/reports-dialog";
import { ControlFilters } from "@/components/associates/control-filters";
import { ControlLegend, ControlMatrix, type MatrixRow } from "@/components/associates/control-matrix";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { PROVISIONAL_WARNING_DAYS, provisionalState } from "@/lib/associates/alerts";
import { matchesQuery } from "@/lib/associates/list";
import { controlBlocks } from "@/lib/associates/control-rows";
import {
  audienceFromSlug,
  audienceLabels,
  audienceSlugs,
  directorateLabels,
  directorateSlug,
  filterBlocks,
  hiddenDirectorates,
  hiddenParam,
  matrixGroups,
  packStatuses,
  type MatrixPerson,
  MATRIX_AUDIENCES,
  pendingCount,
  relativesOnce,
  rowHasPending,
  statusMap,
} from "@/lib/associates/controls";
import { statusFilter, todayISO } from "@/lib/associates/model";
import * as associatesData from "@/lib/server/associates/associates";
import * as controls from "@/lib/server/associates/controls";
import * as functionsData from "@/lib/server/associates/functions";
import * as relativesData from "@/lib/server/associates/relatives";
import { NAME_WIDTH_COOKIES, nameWidthOf } from "@/lib/column-width";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Controle de dados" };

type Search = { publico?: string; q?: string; pendencias?: string; situacao?: string; ocultar?: string };

/**
 * Controle de dados pessoais (Doc 22): uma só matriz pessoa × item, com as diretorias em sequência (Métodos
 * Educativos, Administrativa, Financeira, Comunicação), para um público (abas Jovens | Adultos). Linhas = associados
 * ativos do público (Situação: ativos, desligados com registro, para ver o que falta remover, ou todos); na aba
 * Jovens, cada jovem tem logo abaixo as linhas dos seus familiares (menos quem também é associado ativo: os itens
 * dele ficam na linha de adulto); o familiar compartilhado aparece uma vez só, sob o jovem de quem é responsável
 * legal (depois mãe/pai, depois o primeiro da lista). Colunas = itens ativos do público (Jovens:
 * também os de familiar), agrupados por diretoria; `?ocultar=` esconde diretorias.
 */
export default async function ControlPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("controle:ver")) redirect("/associados");
  const { db, groupId } = member;
  const today = todayISO();
  const nameWidth = nameWidthOf((await cookies()).get(NAME_WIDTH_COOKIES.controle)?.value);
  const audience = audienceFromSlug(search.publico);
  const hidden = hiddenDirectorates(search.ocultar);
  const status = statusFilter(search.situacao);

  const [allItems, associates, functions, statuses, links, renewalReviews] = await Promise.all([
    controls.items(db, groupId),
    associatesData.list(db, groupId),
    functionsData.list(db, groupId),
    controls.statuses(db, groupId),
    audience === "jovem" ? relativesData.links(db, groupId) : Promise.resolve([]),
    pendingRegistrationReviews(db, groupId),
  ]);
  // Registro provisório do público: jovens ficam fora da matriz até o definitivo (os adultos estão nela). Vira a mesma
  // pílula da lista de associados, na barra, levando à lista filtrada, onde se acompanha o prazo de cada um.
  const provisional = associates.flatMap((a) => {
    const state = (a.branch === "adulto") === (audience === "adulto") ? provisionalState(a, today) : null;
    return state ? [state] : [];
  });
  const provisionalDue = provisional.filter((state) => state.level !== "em_dia").length;
  // Diretorias recolhidas (`ocultar`, accordion na faixa da matriz) viram uma coluna-resumo; pendências, filtros e
  // relatórios contam só as abertas, como o link de Início, que recolhe as diretorias fora do escopo de quem vê.
  const allGroups = matrixGroups(allItems, audience);
  const items = allGroups.flatMap((group) => (hidden.includes(group.directorate) ? [] : group.items));
  const map = statusMap(statuses);
  const itemIds = new Set(items.map((item) => item.id));
  const matrixItemIds = new Set(allGroups.flatMap((group) => group.items.map((item) => item.id)));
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
    // desligados só com registro (o que falta remover); sem registro não há o que controlar
    include: (p) =>
      status === "ativos"
        ? p.active
        : status === "desligados"
          ? !p.active && withRecord.has(p.id)
          : p.active || withRecord.has(p.id),
  });
  const pendingCells = pendingCount(
    blocks.flatMap((b) => [b.person, ...b.relatives]),
    items,
    map,
    { includeInactive: status !== "ativos" },
  );
  const pendingOnly = search.pendencias === "1";
  // filtra e só então tira o familiar repetido (fica sob o primeiro irmão mostrado); com "só pendências", sai o
  // irmão que só entrava pela pendência do familiar já mostrado acima
  const shown = relativesOnce(
    filterBlocks(blocks, items, map, { matches: (name) => matchesQuery(name, search.q), pendingOnly }),
    homes,
  ).filter((b) => !pendingOnly || [b.person, ...b.relatives].some((p) => rowHasPending(p, items, map)));
  // o texto da busca já cumpriu o papel no servidor: não vai para o navegador
  const plain = (person: MatrixPerson) => {
    const copy = { ...person };
    delete copy.search;
    return copy;
  };
  const people: MatrixRow[] = shown.flatMap(({ person, relatives }) => [
    { key: person.id, person: plain(person) },
    ...relatives.map((relative) => ({
      key: `${person.id}:r:${relative.id}`,
      person: plain(relative),
      parent: person.name,
    })),
  ]);
  const shownIds = new Set(shown.map((b) => b.person.id));
  const shownRelatives = new Set(shown.flatMap((b) => b.relatives.map((r) => r.id)));
  const rows = statuses.filter(
    (row) =>
      matrixItemIds.has(row.item_id) &&
      (row.associate_id
        ? shownIds.has(row.associate_id)
        : row.relative_id !== null && shownRelatives.has(row.relative_id)),
  );

  // Links que trocam parâmetros mantendo os outros filtros.
  const href = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(
      Object.entries(search).filter(([, value]) => typeof value === "string" && value) as [string, string][],
    );
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value);
      else next.delete(key);
    const query = next.toString();
    return query ? `/associados/controle?${query}` : "/associados/controle";
  };
  const groups = allGroups.map((group) => {
    const collapsed = hidden.includes(group.directorate);
    const nextHidden = collapsed ? hidden.filter((d) => d !== group.directorate) : [...hidden, group.directorate];
    return { ...group, collapsed, toggleHref: href({ ocultar: hiddenParam(nextHidden) || null }) };
  });
  // Jovens | Adultos são duas vistas (colunas diferentes), não um filtro: abas ao lado do título, mantendo os filtros
  const tabs = MATRIX_AUDIENCES.map((a) => ({
    href: href({ publico: audienceSlugs[a] }),
    label: audienceLabels[a],
    active: a === audience,
  }));
  const collapsedNames = groups.filter((g) => g.collapsed).map((g) => directorateSlug(g.directorate));
  const canEdit = member.can("controle:editar");
  // PDFs com as mesmas diretorias ocultas da tela (os dois públicos, sempre só os ativos)
  const pdfQuery = hidden.length ? `ocultar=${hiddenParam(hidden)}` : "";

  const audienceText = audienceLabels[audience].toLowerCase();
  const peopleCount = shown.length;
  const specials = (pendingOnly || pendingCells > 0) && (
    <AttentionLink
      href={href({ pendencias: pendingOnly ? null : "1" })}
      icon={<IconAlertCircle />}
      active={pendingOnly}
      title={
        pendingOnly
          ? "Mostrar todos"
          : `Só quem tem pendência (sem registro ou a remover)${collapsedNames.length ? " nas diretorias abertas" : ""}`
      }
    >
      {pendingCells} {pendingCells === 1 ? "pendência" : "pendências"}
    </AttentionLink>
  );
  const provisionalLink = provisional.length > 0 && (
    <AttentionLink
      href={`/associados?registro=provisorio${audience === "adulto" ? "&ramo=adulto" : ""}`}
      icon={<IconHourglassLow />}
      tone={provisionalDue > 0 ? "urgent" : "caution"}
      title={
        (audience === "jovem"
          ? "Jovens com registro provisório ainda não aparecem na matriz: entram nela no registro definitivo."
          : "Adultos com registro provisório: o definitivo precisa sair antes do prazo.") +
        (provisionalDue > 0
          ? ` ${provisionalDue} ${provisionalDue === 1 ? "vencido ou vencendo" : "vencidos ou vencendo"} em até ${PROVISIONAL_WARNING_DAYS} dias.`
          : "") +
        " Abre a lista de associados."
      }
    >
      {provisional.length} {provisional.length === 1 ? "registro provisório" : "registros provisórios"}
    </AttentionLink>
  );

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
              reports={permittedReports(member)}
              context={
                hidden.length
                  ? Object.fromEntries(
                      ["doc-22", "pendencias"].map((slug) => [
                        slug,
                        { query: pdfQuery, note: "Nesta tela: sem as diretorias recolhidas." },
                      ]),
                    )
                  : {}
              }
            />
          }
          description={
            <>
              Acompanhamento dos registros individuais (Paxtu, fichas, canais):{" "}
              {canEdit ? "clique numa célula para registrar a situação." : "você pode ver, mas não alterar."} Clique na
              faixa de uma diretoria para recolher ou abrir.
            </>
          }
        >
          <ControlFilters
            specials={
              <>
                {specials}
                {provisionalLink}
              </>
            }
            result={
              <>
                <strong className="num text-foreground">{peopleCount}</strong>{" "}
                {audience === "jovem"
                  ? peopleCount === 1
                    ? "jovem"
                    : "jovens"
                  : peopleCount === 1
                    ? "adulto"
                    : "adultos"}
              </>
            }
          />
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
        <SectionCard className="min-w-0">
          {allGroups.length === 0 ? (
            <EmptyState
              art="start"
              title={`Nenhum item ativo para ${audienceText}.`}
              action={
                member.can("controle:configurar") && (
                  <Link href="/associados/configuracoes/itens" className={buttonVariants({ variant: "outline" })}>
                    Ver os itens de controle
                  </Link>
                )
              }
            />
          ) : items.length === 0 ? (
            <EmptyState
              art="filtered"
              title="Todas as diretorias estão recolhidas."
              description="Abra uma diretoria para ver os itens dela."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {groups.map((group) => (
                    <Link
                      key={group.directorate}
                      href={group.toggleHref}
                      scroll={false}
                      replace
                      className={buttonVariants({ variant: "outline" })}
                    >
                      {directorateLabels[group.directorate]}
                    </Link>
                  ))}
                </div>
              }
            />
          ) : shown.length === 0 ? (
            <EmptyState
              art={search.q ? "filtered" : "start"}
              title={search.pendencias === "1" ? "Nenhuma pendência." : "Nenhum associado neste público."}
              description={search.q ? "Tente outro nome ou limpe a busca." : undefined}
            />
          ) : (
            <ControlMatrix
              groups={groups}
              people={people}
              statuses={packStatuses(
                rows,
                groups.flatMap((group) => group.items.map((item) => item.id)),
              )}
              canEdit={canEdit}
              canStandardize={canStandardizeControls(member)}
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
