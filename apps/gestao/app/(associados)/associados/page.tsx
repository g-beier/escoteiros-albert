import { upperCaseName } from "@geas/ui/lib/text";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { Fragment } from "react";
import {
  IconClockExclamation,
  IconClockCheck,
  IconClockQuestion,
  IconClipboardCheck,
  IconListCheck,
  IconHourglassLow,
  IconPlugConnectedX,
  IconPlus,
} from "@tabler/icons-react";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { Badge } from "@geas/ui/components/badge";
import { buttonVariants } from "@geas/ui/components/button";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import {
  AssociateBulkEdit,
  AssociateSelect,
  AssociateSelectAll,
  AssociateSelectGroup,
} from "@/components/associates/bulk-edit";
import { AssociateFilters } from "@/components/associates/associate-filters";
import { AppHeader } from "@/components/associates/app-header";
import { ProvisionalBadge } from "@/components/associates/provisional-badge";
import { ReportsDialog } from "@/components/associates/reports-dialog";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { activeFunctionKinds, scouterSections } from "@/lib/associates/controls";
import { PROVISIONAL_REGISTRATION_DAYS, provisionalState, transitionOf } from "@/lib/associates/alerts";
import {
  byRegistration,
  cardSorts,
  DEFAULT_CARD_SORT,
  nextCardSort,
  listGroups,
  matchesQuery,
  placeOf,
  sortRows,
  withCardSort,
  type CardSort,
  type CardSortField,
  type ListGroup,
} from "@/lib/associates/list";
import { HEAD_TRIGGER, HeadIcons } from "@/components/shell/column-head";
import {
  ageInYears,
  ageLabel,
  BRANCH_TABS,
  DELETION_DAYS,
  isScoutBranch,
  statusFilter,
  todayISO,
  type AssociateProfile,
} from "@/lib/associates/model";
import { dateBR } from "@/lib/format";
import * as associatesData from "@/lib/server/associates/associates";
import * as sectionsData from "@/lib/server/associates/sections";
import * as functionsData from "@/lib/server/associates/functions";
import { pendingRemovalIds } from "@/lib/server/associates/leaving";
import { pageSession } from "@/lib/server/session";

type Search = {
  ramo?: string;
  situacao?: string;
  q?: string;
  revisao?: string;
  /** `provisorio`: só os ativos com registro provisório. */
  registro?: string;
  excluido?: string;
  /** Ordem de cada cartão, `<cartão>:<campo>` (`cardSorts`); sem valor = por nome. */
  ordem?: string | string[];
};

/**
 * Lista de associados em cartões lado a lado (1 a 3 colunas conforme a tela), para os dados ficarem perto do nome:
 * na aba Todos um cartão por ramo (adultos com Escotistas, Diretores… dentro), na aba de um ramo de jovens um por
 * seção, na aba Adultos um por função (pela função ativa; quem tem várias aparece em cada uma). Filtro de situação e
 * efetivo no topo. `revisao=para_revisar`: só os cadastros do registro rápido ainda não revisados (049).
 */
export default async function AssociatesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;

  const [all, functions, catalog, toRemove] = await Promise.all([
    associatesData.list(db, groupId),
    functionsData.list(db, groupId),
    member.associates.canReview ? sectionsData.catalog(db, groupId) : null,
    member.associates.canReview ? pendingRemovalIds(db, groupId) : [],
  ]);
  const branch = params.ramo && isScoutBranch(params.ramo) ? params.ramo : "";
  const status = statusFilter(params.situacao);
  const today = todayISO();
  const kinds = activeFunctionKinds(functions, today);
  const scouterOf = scouterSections(functions, today);

  const active = all.filter((a) => a.active);
  const youth = active.filter((a) => a.branch !== "adulto").length;
  const onlyReview = params.revisao === "para_revisar";
  const toReview = all.filter((a) => a.review_status === "para_revisar").length;
  const onlyProvisional = params.registro === "provisorio";
  const provisional = active.flatMap((a) => provisionalState(a, today) ?? []);
  const provisionalDue = provisional.filter((state) => state.level !== "em_dia").length;
  const shown = all.filter(
    (a) =>
      (!onlyReview || a.review_status === "para_revisar") &&
      (!onlyProvisional || provisionalState(a, today)) &&
      (!branch || a.branch === branch) &&
      (status === "todos" || (status === "ativos") === a.active) &&
      matchesQuery(a.name, params.q),
  );
  const groups = listGroups(shown, branch, kinds);
  const selectable = new Map(
    groups.flatMap((group) =>
      group.rows
        .filter((person) => person.active)
        .map(
          (person) =>
            [
              person.id,
              {
                id: person.id,
                name: person.name,
                branch: person.branch,
                pendingReview: person.review_status === "para_revisar",
              },
            ] as const,
        ),
    ),
  );
  const shownActive = shown.filter((a) => a.active).length;
  const shownInactive = shown.length - shownActive;
  const canBulk = Boolean(catalog && selectable.size);

  // Abas mantêm busca e situação; trocam só o ramo.
  const hrefFor = (ramo: string) => {
    const next = new URLSearchParams();
    if (ramo) next.set("ramo", ramo);
    if (params.situacao) next.set("situacao", params.situacao);
    if (params.q) next.set("q", params.q);
    if (onlyReview) next.set("revisao", "para_revisar");
    if (onlyProvisional) next.set("registro", "provisorio");
    return next.size ? `/associados?${next}` : "/associados";
  };
  // Ordem por cartão: os cabeçalhos são links que trocam só a do cartão e mantêm o resto da URL.
  const sorts = cardSorts(params.ordem);
  const sortHref = (card: string, sort: CardSort) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(params))
      if (key !== "ordem" && key !== "excluido" && typeof value === "string") next.set(key, value);
    for (const value of withCardSort(sorts, card, sort)) next.append("ordem", value);
    return next.size ? `/associados?${next}` : "/associados";
  };
  const scouterFor = (row: { id: string }) => scouterOf.get(row.id);
  const renderTable = (card: string, tableGroups: ListGroup[], caption: string) => {
    const sort = sorts.get(card) ?? DEFAULT_CARD_SORT;
    const head = (field: CardSortField, label: React.ReactNode, title: string) => (
      <Link
        href={sortHref(card, nextCardSort(sort, field))}
        scroll={false}
        className={cn(HEAD_TRIGGER, sort.field === field && "text-foreground")}
        title={
          sort.field === field
            ? `${title} (${sort.dir === "asc" ? "crescente" : "decrescente"}; clique para inverter)`
            : title
        }
      >
        {label}
        <HeadIcons sorted={sort.field === field} dir={sort.dir} />
      </Link>
    );
    const ariaSort = (field: CardSortField) =>
      sort.field === field ? (sort.dir === "asc" ? "ascending" : "descending") : undefined;
    return (
      // min-w-0: a regra antiga de `table` (theme.css) pede 720px e faria a tabela vazar do cartão.
      <Table className="min-w-0 table-fixed">
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {canBulk && (
              <TableHead className="w-10">
                <AssociateSelectGroup
                  label={caption}
                  ids={tableGroups.flatMap((group) => group.rows.filter((row) => row.active).map((row) => row.id))}
                />
              </TableHead>
            )}
            <TableHead aria-sort={ariaSort("nome")}>{head("nome", "Nome", "Ordenar por nome")}</TableHead>
            {/* Cartão estreito (container < 40rem): coluna menor, rótulo e conteúdo só com a equipe. */}
            <TableHead className="w-28 max-sm:hidden @min-[40rem]:w-48" aria-sort={ariaSort("equipe")}>
              {head(
                "equipe",
                <>
                  <span className="@min-[40rem]:hidden">Equipe</span>
                  <span className="hidden @min-[40rem]:inline">Seção / Equipe</span>
                </>,
                "Ordenar por seção e equipe",
              )}
            </TableHead>
            <TableHead className="w-20 text-right max-sm:pr-4">Idade</TableHead>
            <TableHead className="w-28 pr-4 max-sm:hidden" aria-sort={ariaSort("nascimento")}>
              {head("nascimento", "Nasc.", "Ordenar por data de nascimento")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tableGroups.map((group) => (
            <Fragment key={group.key}>
              <GroupRow group={group} canBulk={canBulk} />
              {sortRows(group.rows, sort, group.key === "adulto-escotista" ? scouterFor : undefined).map((row) => (
                <AssociateLine
                  key={row.id}
                  associate={row}
                  today={today}
                  canBulk={canBulk}
                  scouterOf={group.key === "adulto-escotista" ? scouterFor(row) : undefined}
                />
              ))}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    );
  };

  const count = (
    <SectionCount>
      {status !== "desligados" && `${shownActive} ${shownActive === 1 ? "ativo" : "ativos"}`}
      {status === "todos" && " · "}
      {status !== "ativos" && `${shownInactive} ${shownInactive === 1 ? "desligado" : "desligados"}`}
    </SectionCount>
  );
  const withBulk = (content: React.ReactNode) =>
    canBulk && catalog ? (
      <AssociateBulkEdit key={hrefFor(branch)} catalog={catalog} people={[...selectable.values()]}>
        {content}
      </AssociateBulkEdit>
    ) : (
      content
    );

  const cards = listCards(groups, branch);
  const body =
    groups.length === 0 ? (
      <SectionCard>
        <SectionHeader title={BRANCH_TABS.find((t) => t.value === branch)?.label ?? "Associados"}>
          {count}
        </SectionHeader>
        <EmptyState title="Nenhum associado encontrado." />
      </SectionCard>
    ) : (
      withBulk(
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            {canBulk ? (
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <AssociateSelectAll /> Selecionar todos
              </label>
            ) : (
              <span />
            )}
            {count}
          </div>
          {/* Colunas de 36rem, no máximo 3 e nunca mais que os cartões: a lista ocupa a largura toda (um cartão
              sozinho vai de ponta a ponta) e cada cartão tem espaço para o nome inteiro. */}
          <div className="gap-4" style={{ columns: `36rem ${Math.min(3, cards.length)}` }}>
            {cards.map((card) => (
              <SectionCard key={card.key} className="@container mb-4 break-inside-avoid">
                <SectionHeader title={card.label}>
                  <SectionCount>
                    <span className="num">{card.count}</span>
                  </SectionCount>
                </SectionHeader>
                {renderTable(card.key, card.groups, card.label)}
              </SectionCard>
            ))}
          </div>
        </div>,
      )
    );

  return (
    <div className="shell">
      <AppHeader current="/associados" member={member} />
      <PageBody>
        <PageHeader
          title="Associados"
          crumbs={[{ label: "Associados" }]}
          description={
            <>
              Efetivo hoje: <strong className="num">{active.length}</strong> {active.length === 1 ? "ativo" : "ativos"}{" "}
              (<span className="num">{youth}</span> {youth === 1 ? "jovem" : "jovens"} e{" "}
              <span className="num">{active.length - youth}</span> {active.length - youth === 1 ? "adulto" : "adultos"}
              ).
            </>
          }
          notices={
            <>
              {toRemove.length > 0 && (
                <AttentionLink
                  href="/associados/desligamento?pendentes=1"
                  icon={<IconPlugConnectedX />}
                  title="Desligados com grupos, sistemas ou e-mails ainda por remover: abre o assistente"
                >
                  {toRemove.length} {toRemove.length === 1 ? "desligado" : "desligados"} com acessos a remover
                </AttentionLink>
              )}
              {onlyProvisional ? (
                <AttentionLink
                  href={filterToggle(params, "registro", null)}
                  icon={<IconHourglassLow />}
                  active
                  title="Mostrar todos os associados"
                >
                  Só registro provisório
                </AttentionLink>
              ) : (
                provisional.length > 0 && (
                  <AttentionLink
                    href={filterToggle(params, "registro", "provisorio")}
                    icon={<IconHourglassLow />}
                    title={`Registro provisório vale ${PROVISIONAL_REGISTRATION_DAYS} dias desde a entrada`}
                  >
                    {provisional.length} com registro provisório
                    {provisionalDue > 0 &&
                      ` (${provisionalDue} ${provisionalDue === 1 ? "vencido ou vencendo" : "vencidos ou vencendo"})`}
                  </AttentionLink>
                )
              )}
              {onlyReview ? (
                <AttentionLink
                  href={filterToggle(params, "revisao", null)}
                  icon={<IconClipboardCheck />}
                  active
                  title="Mostrar todos os associados"
                >
                  Só os para revisar
                </AttentionLink>
              ) : (
                toReview > 0 && (
                  <AttentionLink
                    href={filterToggle(params, "revisao", "para_revisar")}
                    icon={<IconClipboardCheck />}
                    title="Cadastros ainda não revisados"
                  >
                    {toReview} para revisar
                  </AttentionLink>
                )
              )}
            </>
          }
          actions={
            <>
              <ReportsDialog toReview={toReview} />
              {member.associates.canWrite && (
                <Link href="/associados/inscricao/nova" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  <IconListCheck data-icon="inline-start" /> Inscrever jovem
                </Link>
              )}
              {member.associates.canWrite && (
                <Link href="/associados/novo" className={buttonVariants({ size: "lg" })}>
                  <IconPlus data-icon="inline-start" /> Novo associado
                </Link>
              )}
            </>
          }
        >
          <SectionTabs
            label="Ramos"
            tabs={BRANCH_TABS.map((t) => ({ href: hrefFor(t.value), label: t.label, active: t.value === branch }))}
          />
          <AssociateFilters />
        </PageHeader>
        {params.excluido === "1" && (
          <p role="status" className="m-0 mb-4 surface px-4 py-3 text-sm">
            Cadastro excluído: some das telas agora e é apagado de vez em {DELETION_DAYS} dias. Até lá, dá para
            restaurar em{" "}
            <Link href="/associados/configuracoes/excluidos" className="font-semibold text-primary hover:underline">
              Configurações › Excluídos
            </Link>
            .
          </p>
        )}
        {body}
      </PageBody>
    </div>
  );
}

/** Liga (`value`) ou desliga (null) um filtro dos avisos (revisão, registro provisório), mantendo os demais. */
function filterToggle(params: Search, key: "revisao" | "registro", value: string | null) {
  const next = new URLSearchParams(
    Object.entries(params).filter(
      ([name, current]) => name !== key && name !== "excluido" && typeof current === "string",
    ) as [string, string][],
  );
  if (value) next.set(key, value);
  return next.size ? `/associados?${next}` : "/associados";
}

type ListCard = { key: string; label: string; count: number; groups: ListGroup[] };

/**
 * Cartões da lista: na aba Todos, um por ramo (adultos com seus subgrupos dentro); na aba de um ramo de
 * jovens, um por seção; na aba Adultos, um por função.
 */
function listCards(groups: ListGroup[], branch: string): ListCard[] {
  if (!branch) {
    const cards: ListCard[] = [];
    for (const group of groups) {
      if (group.level === "root")
        cards.push({
          key: group.key,
          label: group.label,
          count: group.count,
          groups: group.rows.length ? byRegistration(group.key, group.rows) : [],
        });
      else cards.at(-1)?.groups.push(group);
    }
    return cards.map((card) => ({ ...card, groups: card.groups.filter((g) => g.label || g.rows.length) }));
  }
  if (branch === "adulto")
    return groups.map((group) => ({
      key: group.key,
      label: group.label,
      count: group.count,
      groups: [{ ...group, label: "" }],
    }));
  const bySection = new Map<string, AssociateProfile[]>();
  for (const row of groups.flatMap((group) => group.rows)) {
    const section = row.section || "Sem seção";
    bySection.set(section, [...(bySection.get(section) ?? []), row]);
  }
  return [...bySection.entries()]
    .sort(([a], [b]) => (a === "Sem seção" ? 1 : b === "Sem seção" ? -1 : a.localeCompare(b, "pt-BR")))
    .map(([section, rows]) => ({
      key: section,
      label: section,
      count: rows.length,
      groups: byRegistration(section, rows),
    }));
}

/**
 * Subtítulo dentro de um cartão: no de Adultos da aba Todos, o grupo por função (Escotistas, Diretores…) ou Sem
 * função; nos de jovens com algum provisório, Registro definitivo / Registro provisório (como no Doc 10).
 */
function GroupRow({ group, canBulk }: { group: ListGroup; canBulk: boolean }) {
  if (!group.label) return null;
  const label = (
    <>
      {group.label} <span className="num font-normal text-muted-foreground">({group.count})</span>
    </>
  );
  const visible = canBulk ? 5 : 4;
  // Abaixo de `sm` Seção e Nasc. somem; um colSpan maior que as colunas visíveis criaria colunas fantasmas na
  // tabela `table-fixed` e espremeria o nome. Uma célula por tamanho de tela, a outra fica `display: none`.
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={visible} className="bg-muted/60 text-xs font-semibold text-muted-foreground max-sm:hidden">
        {label}
      </TableCell>
      <TableCell colSpan={visible - 2} className="bg-muted/60 text-xs font-semibold text-muted-foreground sm:hidden">
        {label}
      </TableCell>
    </TableRow>
  );
}

/** Linha do associado. Entrada, passagens e histórico ficam só na ficha. `scouterOf`: seções do escotista. */
function AssociateLine({
  associate,
  today,
  canBulk,
  scouterOf,
}: {
  associate: AssociateProfile;
  today: string;
  canBulk: boolean;
  scouterOf?: string[];
}) {
  const place = placeOf(associate, scouterOf);
  const provisional = provisionalState(associate, today);
  return (
    <TableRow
      className={cn(
        canBulk && "has-[[data-slot=checkbox][data-checked]]:bg-accent",
        !associate.active && "text-muted-foreground",
      )}
    >
      {canBulk && (
        <TableCell>{associate.active && <AssociateSelect id={associate.id} name={associate.name} />}</TableCell>
      )}
      {/* Nome inteiro: o que não cabe quebra linha (nunca reticências); os selos vão ao lado ou descem juntos. */}
      <TableCell className="whitespace-normal">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <Link
            href={`/associados/${associate.id}`}
            data-copy
            draggable={false}
            className="min-w-0 leading-snug font-medium break-words hover:underline"
          >
            {upperCaseName(associate.name)}
          </Link>
          {associate.review_status === "para_revisar" && (
            <Badge variant="caution" className="shrink-0">
              Revisar
            </Badge>
          )}
          {provisional && <ProvisionalBadge state={provisional} className="shrink-0" />}
          {!associate.active && (
            // A data só no cartão largo: no estreito ela tomaria a coluna toda e o nome sumiria.
            <Badge
              variant="outline"
              className="shrink-0"
              title={associate.left_on ? `Desligado em ${dateBR(associate.left_on)}` : undefined}
            >
              Desligado
              {associate.left_on && <span className="hidden @min-[40rem]:inline"> em {dateBR(associate.left_on)}</span>}
            </Badge>
          )}
        </span>
      </TableCell>
      <TableCell className="text-xs text-muted-foreground max-sm:hidden" title={place || undefined}>
        {associate.patrol && !scouterOf?.length ? (
          // A equipe (folha) tem prioridade. No cartão estreito aparece sozinha. No largo, "Seção ›" vem antes dela
          // se couber inteira: a linha é invertida (row-reverse) e quebra; sem espaço, a seção desce para uma segunda
          // linha escondida (altura de uma linha) e fica só a equipe, com reticências se nem ela couber.
          <>
            <span className="sr-only">{place}</span>
            <span aria-hidden className="flex max-h-4 min-w-0 flex-row-reverse flex-wrap justify-end overflow-hidden">
              <span className="max-w-full min-w-0 truncate">{associate.patrol}</span>
              <span className="hidden shrink-0 whitespace-nowrap @min-[40rem]:inline">{associate.section} ›&nbsp;</span>
            </span>
          </>
        ) : (
          <span className="block truncate">{place || "—"}</span>
        )}
      </TableCell>
      <TableCell className="py-0 text-right num max-sm:pr-4">
        <span className="flex min-h-7 items-center justify-end gap-1.5">
          <TransitionIndicator associate={associate} today={today} />
          {ageLabel(ageInYears(associate.birth_date, today))}
        </span>
      </TableCell>
      <TableCell className="pr-4 num max-sm:hidden">
        {associate.birth_date ? dateBR(associate.birth_date) : "—"}
      </TableCell>
    </TableRow>
  );
}

/** Sinaliza na lista os jovens ativos que já entraram na janela da próxima passagem. */
function TransitionIndicator({ associate, today }: { associate: AssociateProfile; today: string }) {
  const transition = transitionOf(associate, today);
  if (!transition) return null;

  const partida = associate.branch === "pioneiro";
  const Icon =
    transition.level === "critico"
      ? IconClockExclamation
      : transition.level === "iniciada"
        ? IconClockCheck
        : IconClockQuestion;
  const label =
    transition.level === "critico"
      ? partida
        ? "Partida atrasada"
        : "Passagem atrasada"
      : transition.level === "iniciada"
        ? partida
          ? "Partida programada"
          : "Em transição"
        : partida
          ? "Programar partida"
          : "Preparar passagem";
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "inline-flex shrink-0 align-middle",
        transition.level === "critico"
          ? "text-destructive"
          : transition.level === "iniciada"
            ? "text-success"
            : "text-primary",
      )}
      title={`${transition.label}: ${transition.text}. Prazo: ${dateBR(transition.dueOn)}.`}
    >
      <Icon className="size-5" aria-hidden />
    </span>
  );
}
