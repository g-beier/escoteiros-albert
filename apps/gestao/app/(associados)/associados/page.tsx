import { redirect } from "next/navigation";
import { upperCaseName } from "@geas/ui/lib/text";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import {
  IconClockExclamation,
  IconClockCheck,
  IconClockQuestion,
  IconClipboardCheck,
  IconHourglassLow,
  IconListCheck,
  IconPlugConnectedX,
  IconPlus,
} from "@tabler/icons-react";
import { PageBody, PageHeader } from "@geas/ui";
import { Badge } from "@geas/ui/components/badge";
import { buttonVariants } from "@geas/ui/components/button";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import { AssociateBulkEdit, AssociateSelect, AssociateSelectAll } from "@/components/associates/bulk-edit";
import { AssociateFilters } from "@/components/associates/associate-filters";
import { AppHeader } from "@/components/associates/app-header";
import { ProvisionalBadge } from "@/components/associates/provisional-badge";
import { ReportsDialog } from "@/components/associates/reports-dialog";
import { HEAD_TRIGGER, HeadIcons } from "@/components/shell/column-head";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { activeFunctionKinds, functionKindText, electedDirectors, scouterSections } from "@/lib/associates/controls";
import {
  PROVISIONAL_REGISTRATION_DAYS,
  PROVISIONAL_WARNING_DAYS,
  provisionalState,
  transitionOf,
} from "@/lib/associates/alerts";
import {
  listRows,
  listSortParam,
  matchesQuery,
  nextListSort,
  parseListSort,
  rowSearchText,
  sortListRows,
  type ListRow,
  type ListSortField,
} from "@/lib/associates/list";
import {
  ageInYears,
  ageLabel,
  branchLabels,
  BRANCH_TABS,
  DELETION_DAYS,
  isScoutBranch,
  statusFilter,
  todayISO,
  type AssociateProfile,
} from "@/lib/associates/model";
import { personColors } from "@/lib/associates/reports";
import { dateBR } from "@/lib/format";
import { personBar } from "@geas/ui/lib/person-bar";
import * as associatesData from "@/lib/server/associates/associates";
import * as sectionsData from "@/lib/server/associates/sections";
import * as functionsData from "@/lib/server/associates/functions";
import { pendingRemovalIds } from "@/lib/server/associates/leaving";
import {
  associatesHref,
  canLeaveMany,
  canListAssociates,
  canOpenLeaving,
  canSeeRecords,
  associatesListLabel,
} from "@/lib/associates/access";
import { permittedReports } from "@/lib/associates/reports";
import { pageSession } from "@/lib/server/session";
import { ClearParams } from "@/components/shell/clear-params";
import { RememberList } from "@/components/shell/last-list";

type Search = {
  /** Um ramo (`escoteiro`, `adulto`…); vazio = todos. */
  ramo?: string;
  situacao?: string;
  q?: string;
  revisao?: string;
  /** `provisorio`: só os ativos com registro provisório. */
  registro?: string;
  /** `campo` ou `campo-desc` (`parseListSort`); vazio = nome A→Z. */
  ordem?: string;
  excluido?: string;
};

const SORT_NAMES: Record<ListSortField, string> = {
  nome: "nome",
  ramo: "ramo",
  secao: "seção",
  equipe: "equipe",
  funcao: "função",
  nascimento: "nascimento",
};

/**
 * Lista de associados: uma tabela só, com ramo, seção, equipe e função em colunas próprias (vínculos separados, não
 * a estrutura do grupo). Filtros na barra (busca, ramo, situação, registro provisório, para revisar), uma contagem
 * de resultados e ordem por coluna, todos numa tela só.
 */
export default async function AssociatesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!canListAssociates(member)) redirect(associatesHref(member) ?? "/");
  const { db, groupId } = member;
  // só com a lista: nome, ramo, seção, equipe e função
  const seesRecords = canSeeRecords(member);

  const [all, functions, catalog, toRemove] = await Promise.all([
    associatesData.list(db, groupId),
    functionsData.list(db, groupId),
    member.can("associados:revisar-cadastro") ? sectionsData.catalog(db, groupId) : null,
    canOpenLeaving(member) && member.can("controle:editar") ? pendingRemovalIds(db, groupId) : [],
  ]);
  const today = todayISO();
  const branch = params.ramo && isScoutBranch(params.ramo) ? params.ramo : "";
  const status = statusFilter(params.situacao);
  const onlyReview = params.revisao === "para_revisar";
  const onlyProvisional = params.registro === "provisorio";
  const sort = parseListSort(params.ordem);

  const active = all.filter((a) => a.active);
  const toReview = all.filter((a) => a.review_status === "para_revisar").length;
  const provisional = active.flatMap((a) => provisionalState(a, today) ?? []);
  const provisionalDue = provisional.filter((state) => state.level !== "em_dia").length;

  const inStatus = all.filter((a) => status === "todos" || (status === "ativos") === a.active);
  const filtered = inStatus.filter(
    (a) =>
      (!branch || a.branch === branch) &&
      (!onlyReview || a.review_status === "para_revisar") &&
      (!onlyProvisional || provisionalState(a, today)),
  );
  // a busca vale também para ramo, seção, equipe e função (rowSearchText)
  const rows = sortListRows(
    listRows(
      filtered,
      activeFunctionKinds(functions, today),
      scouterSections(functions, today),
      electedDirectors(functions, today),
    ).filter((row) => matchesQuery(rowSearchText(row), params.q)),
    sort,
  );

  const colorOf = personColors(functions, today);

  const noun = (n: number) =>
    status === "ativos"
      ? n === 1
        ? "ativo"
        : "ativos"
      : status === "desligados"
        ? n === 1
          ? "desligado"
          : "desligados"
        : n === 1
          ? "associado"
          : "associados";

  // Links da tela: mantêm os filtros e trocam só o que mudou (ordem nova volta para a página 1).
  const href = (changes: Partial<Record<keyof Search, string | null>>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...params, excluido: null, ...changes }))
      if (typeof value === "string" && value) next.set(key, value);
    return next.size ? `/associados?${next}` : "/associados";
  };

  const selectable = rows
    .filter((row) => row.associate.active)
    .map(({ associate }) => ({
      id: associate.id,
      name: associate.name,
      branch: associate.branch,
      pendingReview: associate.review_status === "para_revisar",
    }));
  const canBulk = Boolean(catalog && selectable.length);

  const head = (field: ListSortField, label: string) => {
    const on = sort.field === field;
    return (
      <Link
        href={href({ ordem: listSortParam(nextListSort(sort, field)) })}
        scroll={false}
        className={cn(HEAD_TRIGGER, on && "text-foreground")}
        title={on ? `Ordenado por ${SORT_NAMES[field]} (clique para inverter)` : `Ordenar por ${SORT_NAMES[field]}`}
      >
        {label}
        <HeadIcons sorted={on} dir={sort.dir} />
      </Link>
    );
  };
  const ariaSort = (field: ListSortField) =>
    sort.field === field ? (sort.dir === "asc" ? "ascending" : "descending") : undefined;

  const table = (
    // min-w-0: a regra antiga de `table` (theme.css) pede 720px e faria a tabela vazar no celular.
    <Table className="min-w-0">
      <TableCaption className="sr-only">Associados</TableCaption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {canBulk && (
            <TableHead className="w-10">
              <AssociateSelectAll />
            </TableHead>
          )}
          <TableHead aria-sort={ariaSort("nome")}>{head("nome", "Nome")}</TableHead>
          <TableHead className="w-28 max-sm:hidden" aria-sort={ariaSort("ramo")}>
            {head("ramo", "Ramo")}
          </TableHead>
          <TableHead className="max-sm:hidden" aria-sort={ariaSort("secao")}>
            {head("secao", "Seção")}
          </TableHead>
          <TableHead className="max-lg:hidden" aria-sort={ariaSort("equipe")}>
            {head("equipe", "Equipe")}
          </TableHead>
          <TableHead className="max-lg:hidden" aria-sort={ariaSort("funcao")}>
            {head("funcao", "Função")}
          </TableHead>
          {seesRecords && (
            <>
              <TableHead className="w-24 text-right max-md:pr-4">Idade</TableHead>
              <TableHead className="w-28 pr-4 max-md:hidden" aria-sort={ariaSort("nascimento")}>
                {head("nascimento", "Nasc.")}
              </TableHead>
            </>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <AssociateLine
            key={row.associate.id}
            row={row}
            color={colorOf(row.associate)}
            today={today}
            canBulk={canBulk}
            showBirth={seesRecords}
          />
        ))}
      </TableBody>
    </Table>
  );

  const filtersOn = Boolean(branch || onlyReview || onlyProvisional || params.q?.trim());
  const list =
    rows.length === 0 ? (
      <EmptyState
        art={filtersOn ? "filtered" : "start"}
        title={
          filtersOn
            ? "Nenhum associado com estes filtros."
            : status === "desligados"
              ? "Nenhum associado desligado."
              : "Nenhum associado cadastrado."
        }
        description={filtersOn ? "Mude o ramo, a busca ou tire os filtros rápidos." : undefined}
      />
    ) : canBulk && catalog ? (
      <AssociateBulkEdit
        key={[params.ramo, status, params.q, params.revisao, params.registro].join("|")}
        catalog={catalog}
        people={selectable}
        canLeave={canLeaveMany(member)}
      >
        {table}
      </AssociateBulkEdit>
    ) : (
      table
    );

  // Avisos que filtram (registro provisório, para revisar): pílulas na barra, um por vez; ligado, mostra ×. O de
  // acessos a remover leva ao assistente de desligamento.
  const specials = (
    <>
      {(onlyProvisional || provisional.length > 0) && (
        <AttentionLink
          href={href({ registro: onlyProvisional ? null : "provisorio", revisao: null })}
          icon={<IconHourglassLow />}
          active={onlyProvisional}
          // vermelho quando algum já venceu ou vence nos próximos PROVISIONAL_WARNING_DAYS dias
          tone={provisionalDue > 0 ? "urgent" : "caution"}
          title={
            onlyProvisional
              ? "Mostrar todos"
              : `Registro provisório vale ${PROVISIONAL_REGISTRATION_DAYS} dias desde a entrada` +
                (provisionalDue > 0
                  ? `; ${provisionalDue} ${provisionalDue === 1 ? "vencido ou vencendo" : "vencidos ou vencendo"} em até ${PROVISIONAL_WARNING_DAYS} dias`
                  : "")
          }
        >
          {provisional.length} {provisional.length === 1 ? "registro provisório" : "registros provisórios"}
        </AttentionLink>
      )}
      {(onlyReview || toReview > 0) && (
        <AttentionLink
          href={href({ revisao: onlyReview ? null : "para_revisar", registro: null })}
          icon={<IconClipboardCheck />}
          active={onlyReview}
          title={onlyReview ? "Mostrar todos" : "Só os cadastros ainda não revisados"}
        >
          {toReview} para revisar
        </AttentionLink>
      )}
      {toRemove.length > 0 && (
        <AttentionLink
          href="/associados/desligamento?pendentes=1"
          icon={<IconPlugConnectedX />}
          title="Desligados com grupos, sistemas ou e-mails ainda por remover: abre o assistente"
        >
          {toRemove.length} {toRemove.length === 1 ? "desligado" : "desligados"} com acessos a remover
        </AttentionLink>
      )}
    </>
  );

  return (
    <div className="shell">
      <AppHeader current="/associados" member={member} />
      <RememberList scope="associados" href={href({})} />
      <PageBody>
        <PageHeader
          title={associatesListLabel(member)}
          crumbs={[{ label: associatesListLabel(member) }]}
          actions={
            <>
              <ReportsDialog reports={permittedReports(member)} toReview={toReview} />
              {member.can("associados:inscrever") && (
                <Link href="/associados/inscricao/nova" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  <IconListCheck data-icon="inline-start" /> Inscrever jovem
                </Link>
              )}
              {member.can("associados:editar-cadastro") && (
                <Link href="/associados/novo" className={buttonVariants({ size: "lg" })}>
                  <IconPlus data-icon="inline-start" /> Novo associado
                </Link>
              )}
            </>
          }
        >
          <AssociateFilters
            branches={BRANCH_TABS}
            specials={specials}
            result={
              filtersOn ? (
                <>
                  <strong className="num font-semibold text-foreground">{rows.length}</strong> de{" "}
                  <span className="num">{inStatus.length}</span> {noun(inStatus.length)}
                </>
              ) : (
                <>
                  <strong className="num font-semibold text-foreground">{rows.length}</strong> {noun(rows.length)}
                </>
              )
            }
          />
        </PageHeader>
        {params.excluido === "1" && (
          <p role="status" className="m-0 mb-4 surface px-4 py-3 text-sm">
            <ClearParams names={["excluido"]} />
            Cadastro excluído: some das telas agora e é apagado de vez em {DELETION_DAYS} dias. Até lá, dá para
            restaurar em{" "}
            <Link href="/associados/configuracoes/excluidos" className="font-semibold text-primary hover:underline">
              Configurações › Excluídos
            </Link>
            .
          </p>
        )}
        <div className="overflow-hidden surface">{list}</div>
      </PageBody>
    </div>
  );
}

/** Seções (jovem: a dele; escotista: onde atua) e funções, em texto. */
const sectionText = (row: ListRow) => row.sections.join(", ");
const functionText = (row: ListRow) => row.functions.map((kind) => functionKindText(kind, row.elected)).join(", ");

/** Linha do associado. Entrada, passagens e histórico ficam só na ficha. */
function AssociateLine({
  row,
  color,
  today,
  canBulk,
  showBirth,
}: {
  row: ListRow;
  color: string;
  today: string;
  canBulk: boolean;
  showBirth: boolean;
}) {
  const bar = personBar(color);
  const { associate } = row;
  const provisional = provisionalState(associate, today);
  // No celular, ramo, seção (ou função) e equipe descem para baixo do nome: as colunas próprias somem abaixo de `sm`.
  const compact = [branchLabels[row.branch], sectionText(row) || functionText(row), row.patrol]
    .filter(Boolean)
    .join(" · ");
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
      <TableCell style={bar.style} className={cn("whitespace-normal", bar.className && "pl-4", bar.className)}>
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
            <Badge
              variant="outline"
              className="shrink-0"
              title={associate.left_on ? `Desligado em ${dateBR(associate.left_on)}` : undefined}
            >
              Desligado{associate.left_on && ` em ${dateBR(associate.left_on)}`}
            </Badge>
          )}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground sm:hidden">{compact}</span>
      </TableCell>
      <TableCell className="max-sm:hidden">{branchLabels[row.branch]}</TableCell>
      <Muted className="max-sm:hidden" text={sectionText(row)} />
      <Muted className="max-lg:hidden" text={row.patrol ?? ""} />
      <Muted className="max-lg:hidden" text={functionText(row)} />
      {showBirth && (
        <>
          <TableCell className="py-0 text-right num max-md:pr-4">
            <span className="flex min-h-7 items-center justify-end gap-1.5">
              <TransitionIndicator associate={associate} today={today} />
              {ageLabel(ageInYears(associate.birth_date, today))}
            </span>
          </TableCell>
          <TableCell className="pr-4 num max-md:hidden">
            {associate.birth_date ? dateBR(associate.birth_date) : "—"}
          </TableCell>
        </>
      )}
    </TableRow>
  );
}

/** Célula de texto secundário; vazia mostra o traço. */
function Muted({ text, className }: { text: string; className?: string }) {
  return (
    <TableCell className={cn("max-w-56 truncate text-muted-foreground", className)} title={text || undefined}>
      {text || "—"}
    </TableCell>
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
