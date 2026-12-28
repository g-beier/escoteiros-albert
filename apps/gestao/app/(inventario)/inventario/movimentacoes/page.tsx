import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { PageBody, PageHeader } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { IconClipboardCheck } from "@tabler/icons-react";
import { MovementFilters } from "@/components/inventory/movement-filters";
import { Badge } from "@geas/ui/components/badge";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import { AppHeader } from "@/components/inventory/app-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { ConditionPill } from "@/components/inventory/condition-pill";
import { LocationPath, When } from "@/components/inventory/location-path";
import { ReviewCheck, ReviewCheckAll, ReviewSelection } from "@/components/inventory/review";
import { ReviewDetails } from "@/components/inventory/review-details";
import type { MovementListRow } from "@/lib/inventory/model";
import { movementDetail, saleLink, signedQuantity } from "@/lib/inventory/movements";
import {
  MOVEMENT_LABELS,
  REVIEW_LABELS,
  timeBR,
  timestampBR,
  type MovementKind,
  type ReviewStatus,
} from "@/lib/inventory/vocabulary";
import { canUndoMovement } from "@/lib/inventory/access";
import * as locations from "@/lib/server/inventory/locations";
import * as movements from "@/lib/server/inventory/movements";
import { pageSession } from "@/lib/server/session";
import { UndoReview } from "@/components/shell/undo-review";
import { reviewMovements } from "./actions";

const LIMIT = 200;
const STATUSES = Object.keys(REVIEW_LABELS) as ReviewStatus[];
const KINDS = Object.keys(MOVEMENT_LABELS) as MovementKind[];

type Filters = { revisao?: ReviewStatus; tipo?: MovementKind };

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
    revisao: STATUSES.includes(params.revisao as ReviewStatus) ? (params.revisao as ReviewStatus) : undefined,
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
  const canUndo = canUndoMovement(member);
  const toReview = canReview ? rows.filter((m) => m.review_status === "para_revisar").map((m) => m.id) : [];
  const dash = <span className="text-muted-foreground">—</span>;

  return (
    <div className="shell">
      <AppHeader current="/inventario/movimentacoes" member={member} />
      <PageBody>
        <PageHeader
          title="Movimentações"
          crumbs={[{ label: "Inventário", href: "/inventario" }, { label: "Movimentações" }]}
          description="Toda mudança no inventário: entradas, transferências, condição, ajustes, baixas e edições. O que registra quem não pode revisar e tudo o que vem do registro rápido fica para revisar. Se algo estiver errado, corrija no material e marque como revisado com uma nota."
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
        <ReviewSelection key={toReview.join(",")} ids={toReview} action={reviewMovements}>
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
                title={
                  filters.revisao || filters.tipo
                    ? "Nenhuma movimentação com estes filtros."
                    : "Nenhuma movimentação registrada ainda."
                }
                description={filters.revisao || filters.tipo ? "Use “Limpar filtros” para ver todas." : undefined}
              />
            ) : (
              <div className="overflow-x-auto">
                {/* larguras fixas: texto longo (material, divisão, observação) corta com reticências, nunca invade a vizinha */}
                <Table className="min-w-[1180px] table-fixed">
                  <TableCaption className="sr-only">Movimentações do inventário</TableCaption>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      {toReview.length > 0 && (
                        <TableHead className={cn("w-10")}>
                          <ReviewCheckAll />
                        </TableHead>
                      )}
                      <TableHead className="w-36">Data</TableHead>
                      <TableHead>Material</TableHead>
                      <TableHead className="w-28">Tipo</TableHead>
                      <TableHead className="w-24 text-right">Quantidade</TableHead>
                      <TableHead>Divisão</TableHead>
                      <TableHead>Detalhe</TableHead>
                      <TableHead className="w-44">Observação</TableHead>
                      <TableHead className="w-36">Revisão</TableHead>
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
                      return (
                        <TableRow key={m.id}>
                          {toReview.length > 0 && (
                            <TableCell>
                              {m.review_status === "para_revisar" && (
                                <ReviewCheck id={m.id} label={`${MOVEMENT_LABELS[m.kind]} de ${m.material_name}`} />
                              )}
                            </TableCell>
                          )}
                          <TableCell>
                            <When date={timestampBR(m.created_at)} time={timeBR(m.created_at)} />
                          </TableCell>
                          <TableCell className="font-semibold">
                            <Link
                              href={`/inventario/materiais/${m.material_id}`}
                              className="block truncate hover:underline"
                              title={m.material_name}
                            >
                              {m.material_name}
                            </Link>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{MOVEMENT_LABELS[m.kind]}</Badge>
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right num font-semibold",
                              quantity?.startsWith("−") && "text-destructive",
                              quantity?.startsWith("+") && "text-success",
                            )}
                          >
                            {quantity ?? dash}
                          </TableCell>
                          <TableCell>
                            {/* transferência: origem em cima, destino embaixo */}
                            {from && to ? (
                              <>
                                <LocationPath path={from} />
                                <span className="flex min-w-0 gap-1">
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
                            <Detail row={m} dash={dash} />
                            {member.can("financeiro:ver-lancamentos") && saleLink(m) && (
                              <>
                                {" "}
                                ·{" "}
                                <Link href={saleLink(m)!.href} className="font-medium text-primary hover:underline">
                                  {saleLink(m)!.label}
                                </Link>
                              </>
                            )}
                          </TableCell>
                          <TableCell className="truncate" title={m.notes ?? undefined}>
                            {m.notes || dash}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-1">
                              {/* só o que pede atenção vira pílula; revisado é o estado comum, em texto discreto */}
                              {m.review_status === "para_revisar" ? (
                                <Badge variant="caution">{REVIEW_LABELS[m.review_status]}</Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">{REVIEW_LABELS[m.review_status]}</span>
                              )}
                              <ReviewDetails
                                status={m.review_status}
                                channel={m.channel}
                                byYou={m.created_by === user.id}
                                reviewedByYou={m.reviewed_by === user.id}
                                reviewedAt={m.reviewed_at}
                                notes={m.review_notes}
                              />
                            </span>
                            {canReview && m.review_status === "para_revisar" && (
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                <Link href={`/inventario/materiais/${m.material_id}`} className="text-xs text-primary">
                                  Corrigir
                                </Link>
                                {canUndo &&
                                  (m.kind === "ajuste" ||
                                    (m.unit_id && (m.kind === "condicao" || m.kind === "transferencia"))) && (
                                    <UndoReview area="inventory" id={String(m.id)} />
                                  )}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </ReviewSelection>
      </PageBody>
    </div>
  );
}

/** O que mudou: condição com as pills (de → para), ajuste e edição com antes → depois; peça identificada pela etiqueta. */
function Detail({ row, dash }: { row: MovementListRow; dash: React.ReactNode }) {
  const unit = row.unit_label && (
    <span className="mr-1.5 num whitespace-nowrap text-muted-foreground">{row.unit_label}</span>
  );
  if (row.kind === "condicao") {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {unit}
        <ConditionPill condition={row.from_condition} />
        <span className="text-muted-foreground" aria-hidden>
          →
        </span>
        <span className="sr-only">para</span>
        <ConditionPill condition={row.to_condition} />
      </span>
    );
  }
  if (row.kind === "entrada" && row.to_condition)
    return (
      <span className="inline-flex items-center">
        {unit}
        <ConditionPill condition={row.to_condition} />
      </span>
    );
  const detail = movementDetail(row);
  return detail || unit ? (
    <span className={cn(row.kind === "ajuste" && "num")}>
      {unit}
      {detail}
    </span>
  ) : (
    dash
  );
}
