import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { PageBody, PageHeader } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { IconClipboardCheck } from "@tabler/icons-react";
import { MovementFilters } from "@/components/inventory/movement-filters";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import { AppHeader } from "@/components/inventory/app-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { ConditionPill } from "@/components/inventory/condition-pill";
import { LocationPath, When } from "@/components/inventory/location-path";
import { MovementReview, ReviewCheck, ReviewCheckAll } from "@/components/inventory/review";
import { ReviewStatus } from "@/components/inventory/review-status";
import type { MovementListRow } from "@/lib/inventory/model";
import {
  answerLabel,
  describeMovement,
  movementDetail,
  movementUnit,
  saleLink,
  signedQuantity,
} from "@/lib/inventory/movements";
import { locationOptions } from "@/lib/inventory/locations";
import { isRefused } from "@/lib/inventory/review";
import {
  MOVEMENT_LABELS,
  REVIEW_LABELS,
  timeBR,
  timestampBR,
  type MovementKind,
  type ReviewStatus as Status,
} from "@/lib/inventory/vocabulary";
import { canAnswerMovement } from "@/lib/inventory/access";
import * as locations from "@/lib/server/inventory/locations";
import * as movements from "@/lib/server/inventory/movements";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Movimentações" };

const LIMIT = 200;
const STATUSES = Object.keys(REVIEW_LABELS) as Status[];
const KINDS = Object.keys(MOVEMENT_LABELS) as MovementKind[];

type Filters = { revisao?: Status; tipo?: MovementKind };

/** Lista com os filtros atuais trocando um deles (sem o parâmetro = todos). */
function href(filters: Filters, change: Filters) {
  const next = { ...filters, ...change };
  const query = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
  return query ? `/inventario/movimentacoes?${query}` : "/inventario/movimentacoes";
}

export default async function Movements({
  searchParams,
}: {
  searchParams: Promise<{ revisao?: string; tipo?: string }>;
}) {
  const params = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const filters: Filters = {
    revisao: STATUSES.includes(params.revisao as Status) ? (params.revisao as Status) : undefined,
    tipo: KINDS.includes(params.tipo as MovementKind) ? (params.tipo as MovementKind) : undefined,
  };

  const [rows, paths, pending] = await Promise.all([
    movements.list(member.db, member.groupId, { review: filters.revisao, kind: filters.tipo }, LIMIT),
    locations.listPaths(member.db, member.groupId),
    movements.pendingCount(member.db, member.groupId),
  ]);
  const onlyReview = filters.revisao === "para_revisar";
  const pathOf = new Map(paths.map((p) => [p.id, p.path]));
  const canReview = member.can("inventario:revisar-movimentacoes");
  const canAnswer = canAnswerMovement(member);
  const toReview = canReview ? rows.filter((m) => m.review_status === "para_revisar").map((m) => m.id) : [];
  const dash = <span className="text-muted-foreground">—</span>;
  const selectable = (m: MovementListRow) => m.review_status === "para_revisar";
  const check = (m: MovementListRow) => (
    <ReviewCheck id={m.id} label={`${MOVEMENT_LABELS[m.kind]} de ${m.material_name}`} />
  );
  const review = (m: MovementListRow) => (
    <ReviewStatus
      row={m}
      pathOf={pathOf}
      userId={user.id}
      canReview={canReview}
      canAnswer={canAnswer}
      correctHref={`/inventario/materiais/${m.material_id}`}
    />
  );

  return (
    <div className="shell">
      <AppHeader current="/inventario/movimentacoes" member={member} />
      <PageBody>
        <PageHeader
          title="Movimentações"
          crumbs={[{ label: "Inventário", href: "/inventario" }, { label: "Movimentações" }]}
          description="Toda mudança no inventário. O que registra quem não revisa e tudo o que vem do registro rápido já vale e fica para revisar. Aceite, corrija ou recuse: o que é recusado volta ao que era."
        >
          <MovementFilters
            kinds={KINDS.map((kind) => ({ value: kind, label: MOVEMENT_LABELS[kind] }))}
            specials={
              (onlyReview || pending > 0) && (
                <AttentionLink
                  href={href(filters, { revisao: onlyReview ? undefined : "para_revisar" })}
                  icon={<IconClipboardCheck />}
                  active={onlyReview}
                  title={onlyReview ? "Mostrar todas" : "Só as movimentações ainda não revisadas"}
                >
                  {pending} para revisar
                </AttentionLink>
              )
            }
          />
        </PageHeader>
        <MovementReview key={toReview.join(",")} ids={toReview} locations={locationOptions(paths)}>
          <SectionCard>
            <SectionHeader title="Histórico">
              <SectionCount>
                {rows.length === LIMIT
                  ? `últimas ${LIMIT}`
                  : `${rows.length} ${rows.length === 1 ? "movimentação" : "movimentações"}`}
              </SectionCount>
            </SectionHeader>
            {rows.length === 0 ? (
              <EmptyState
                art={filters.revisao || filters.tipo ? "filtered" : "start"}
                title={
                  filters.revisao || filters.tipo
                    ? "Nenhuma movimentação com estes filtros."
                    : "Nenhuma movimentação registrada ainda."
                }
                description={filters.revisao || filters.tipo ? "Use “Limpar filtros” para ver todas." : undefined}
              />
            ) : (
              <>
                {/* Celular: lista empilhada; a tabela só a partir de `md`. */}
                <ReviewCheckAll label={`Selecionar todas para revisar (${toReview.length})`} />
                <ul className="m-0 list-none divide-y p-0 md:hidden" aria-label="Movimentações do inventário">
                  {rows.map((m) => (
                    <li key={m.id} className="flex items-start gap-3 px-4 py-3">
                      {toReview.length > 0 && (
                        <span className="flex w-4 shrink-0 pt-0.5">{selectable(m) && check(m)}</span>
                      )}
                      <div className="grid min-w-0 flex-1 gap-1">
                        <Link href={`/inventario/materiais/${m.material_id}`} className="font-semibold">
                          {m.material_name}
                        </Link>
                        <p className="m-0 text-sm">
                          {MOVEMENT_LABELS[m.kind]} · {describeMovement(m, pathOf)}
                        </p>
                        {m.notes && <p className="m-0 text-xs text-muted-foreground">{m.notes}</p>}
                        <span className="text-xs">
                          <When date={timestampBR(m.created_at)} time={timeBR(m.created_at)} />
                        </span>
                        {review(m)}
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="scroll-x-reserved max-md:hidden">
                  <Table className="min-w-[1080px] table-fixed">
                    <TableCaption className="sr-only">Movimentações do inventário</TableCaption>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        {toReview.length > 0 && (
                          <TableHead className="w-10">
                            <ReviewCheckAll />
                          </TableHead>
                        )}
                        <TableHead className="w-28">Data</TableHead>
                        <TableHead>Material</TableHead>
                        <TableHead className="w-30">Tipo</TableHead>
                        <TableHead className="w-16 text-right">Qtd.</TableHead>
                        <TableHead>Divisão</TableHead>
                        <TableHead>Detalhe</TableHead>
                        <TableHead className={canReview ? "w-72" : "w-36"}>Revisão</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((m) => {
                        const from = m.from_location_id ? pathOf.get(m.from_location_id) : undefined;
                        // Ajuste e edição não gravam divisão: mostra onde o lote/peça está.
                        const to = m.to_location_id
                          ? pathOf.get(m.to_location_id)
                          : !from && m.item_location_id
                            ? pathOf.get(m.item_location_id)
                            : undefined;
                        const quantity = signedQuantity(m);
                        const refused = isRefused(m.details);
                        return (
                          <TableRow key={m.id}>
                            {toReview.length > 0 && <TableCell>{selectable(m) && check(m)}</TableCell>}
                            <TableCell>
                              <When date={timestampBR(m.created_at)} time={timeBR(m.created_at)} stacked />
                            </TableCell>
                            <TableCell className="font-semibold whitespace-normal">
                              <Link
                                href={`/inventario/materiais/${m.material_id}`}
                                className="line-clamp-2 hover:underline"
                                title={m.material_name}
                              >
                                {m.material_name}
                              </Link>
                            </TableCell>
                            <TableCell>{MOVEMENT_LABELS[m.kind]}</TableCell>
                            <TableCell
                              className={cn(
                                "text-right num font-semibold",
                                quantity?.startsWith("−") && "text-destructive",
                                quantity?.startsWith("+") && "text-success",
                                refused && "font-normal text-muted-foreground line-through",
                              )}
                            >
                              {quantity ?? dash}
                            </TableCell>
                            <TableCell>
                              {/* transferência: origem em cima, destino embaixo */}
                              {from && to ? (
                                <>
                                  <LocationPath path={from} className="block" />
                                  <span className="flex min-w-0 gap-1.5">
                                    <span className="text-muted-foreground" aria-label="para">
                                      →
                                    </span>
                                    <LocationPath path={to} />
                                  </span>
                                </>
                              ) : from || to ? (
                                <LocationPath path={(from ?? to)!} />
                              ) : (
                                dash
                              )}
                            </TableCell>
                            <TableCell className="whitespace-normal">
                              <Detail row={m} sale={member.can("financeiro:ver-lancamentos") ? saleLink(m) : null} />
                            </TableCell>
                            <TableCell>{review(m)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </SectionCard>
        </MovementReview>
      </PageBody>
    </div>
  );
}

/**
 * O que mudou: condição com as pills (de → para), ajuste e edição com antes → depois; peça identificada pela etiqueta.
 * Embaixo, a que movimentação responde (correção ou recusa) e a observação de quem registrou.
 */
function Detail({ row, sale }: { row: MovementListRow; sale: { href: string; label: string } | null }) {
  const label = movementUnit(row);
  const unit = label && <span className="num whitespace-nowrap text-muted-foreground">{label}</span>;
  const pills = row.kind === "condicao" || (row.kind === "entrada" && row.to_condition);
  const detail = pills ? null : movementDetail(row);
  const answer = answerLabel(row.details);
  if (!unit && !pills && !detail && !answer && !row.notes) return <span className="text-muted-foreground">—</span>;
  return (
    <>
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {unit}
        {pills && (
          <span className="inline-flex items-center gap-1.5">
            {row.kind === "condicao" && (
              <>
                <ConditionPill condition={row.from_condition} />
                <span className="text-muted-foreground" aria-hidden>
                  →
                </span>
                <span className="sr-only">para</span>
              </>
            )}
            <ConditionPill condition={row.to_condition} />
          </span>
        )}
        {detail && <span className={cn(row.kind === "ajuste" && "num")}>{detail}</span>}
        {sale && (
          <Link href={sale.href} className="font-medium text-primary hover:underline">
            {sale.label}
          </Link>
        )}
      </span>
      {(answer || row.notes) && (
        <span className="line-clamp-2 text-xs text-muted-foreground" title={row.notes ?? undefined}>
          {[answer, row.notes].filter(Boolean).join(": ")}
        </span>
      )}
    </>
  );
}
