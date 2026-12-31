import type { Metadata } from "next";
import { cache } from "react";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { notFound } from "next/navigation";
import { IconAlertTriangle, IconPencil } from "@tabler/icons-react";
import { PageBody, PageHeader } from "@geas/ui";
import { Badge } from "@geas/ui/components/badge";
import { buttonVariants } from "@geas/ui/components/button";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { When } from "@/components/inventory/location-path";
import { cn } from "@geas/ui/lib/utils";
import { AppHeader } from "@/components/inventory/app-header";
import { locationOptions } from "@/lib/inventory/locations";
import { answerLabel, describeMovement, movementUnit, saleLink, signedQuantity } from "@/lib/inventory/movements";
import type { Lot, MergeCandidate, Movement, Unit } from "@/lib/inventory/model";
import { canAnswerMovement, stockPermissions } from "@/lib/inventory/access";
import * as locationsData from "@/lib/server/inventory/locations";
import * as materials from "@/lib/server/inventory/materials";
import * as movementsData from "@/lib/server/inventory/movements";
import { Expiry } from "@/components/inventory/materials/lots-table";
import { ReviewNotice } from "@/components/inventory/materials/review-notice";
import { MovementReview } from "@/components/inventory/review";
import { ReviewStatus } from "@/components/inventory/review-status";
import { isRefused } from "@/lib/inventory/review";
import { MergeMaterialButton } from "@/components/inventory/materials/merge-material";
import { MaterialStock } from "@/components/inventory/materials/material-stock";
import { LastListLink } from "@/components/shell/last-list";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { MOVEMENT_LABELS, TRACKING_LABELS, timeBR, timestampBR } from "@/lib/inventory/vocabulary";
import { formatCents } from "@/lib/format";
import { getSession, pageSession } from "@/lib/server/session";

/** Uma leitura por requisição, para o título e a página. */
const loadMaterial = cache(materials.get);

/** Aba do navegador com o nome do registro: várias abertas ficam identificáveis. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { member }] = await Promise.all([params, getSession()]);
  const material = member && /^[0-9a-f-]{36}$/i.test(id) ? await loadMaterial(member.db, member.groupId, id) : null;
  return { title: material?.name ?? "Material" };
}

export default async function MaterialDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const can = stockPermissions(member);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const material = await loadMaterial(db, groupId, id);
  if (!material) notFound();
  const isLot = material.tracking === "lot";

  const [paths, lotData, unitData, movements, nextTag, mergeCandidates] = await Promise.all([
    locationsData.listPaths(db, groupId),
    isLot ? materials.lots(db, id) : Promise.resolve([] as Lot[]),
    isLot ? Promise.resolve([] as Unit[]) : materials.units(db, id),
    movementsData.forMaterial(db, id, 100),
    !isLot && material.family_id && can.move ? materials.nextTag(db, material.family_id) : Promise.resolve(null),
    can.configure
      ? materials.mergeCandidates(db, groupId, id, material.tracking)
      : Promise.resolve([] as MergeCandidate[]),
  ]);
  const pathOf = new Map(paths.map((row) => [row.id, row.path]));
  const withPath = <T extends { location_id: string }>(rows: T[]) =>
    rows
      .map((row) => ({ ...row, path: pathOf.get(row.location_id) ?? "—" }))
      .sort((a, b) => a.path.localeCompare(b.path, "pt-BR"));
  const lots = withPath(lotData);
  const units = withPath(unitData);
  const locations = locationOptions(paths);
  const pending = movements.filter((row) => row.review_status === "para_revisar").length;
  const saleLots = lots.filter((row) => row.for_sale);

  return (
    <div className="shell">
      <AppHeader current={`/inventario/materiais/${id}`} member={member} />
      <PageBody width="narrow">
        <PageHeader
          title={material.name}
          crumbs={[
            { label: "Inventário", href: "/inventario" },
            { label: "Materiais", render: <LastListLink scope="materiais">Materiais</LastListLink> },
            { label: material.name },
          ]}
          description={material.description ?? undefined}
          actions={
            (can.edit || can.configure) && (
              <>
                {can.configure && (
                  <MergeMaterialButton material={{ id, name: material.name }} candidates={mergeCandidates} />
                )}
                {can.edit && (
                  <Link
                    href={`/inventario/materiais/${id}/editar`}
                    className={buttonVariants({ variant: "outline", size: "lg" })}
                  >
                    <IconPencil data-icon="inline-start" /> Editar material
                  </Link>
                )}
              </>
            )
          }
        >
          <dl className="m-0 flex flex-wrap gap-x-6 gap-y-2 text-xs">
            <Fact label="Controle">
              {TRACKING_LABELS[material.tracking]}
              {material.consumable && " · consumível"}
            </Fact>
            <Fact label="Família">
              {material.family_name ? (
                <>
                  {material.family_name}
                  {material.family_code && <span className="num text-muted-foreground"> ({material.family_code})</span>}
                </>
              ) : (
                "—"
              )}
            </Fact>
            <Fact label={isLot ? "Quantidade" : "Peças"}>
              <span
                className={cn(
                  "inline-flex items-center gap-1 num font-semibold",
                  material.below_minimum && "text-destructive",
                )}
              >
                {material.below_minimum && <IconAlertTriangle className="size-3.5" aria-label="Abaixo do mínimo" />}
                {material.quantity}
              </span>
              {material.minimum_quantity != null && (
                <span className="text-muted-foreground"> (mínimo {material.minimum_quantity})</span>
              )}
            </Fact>
            <Fact label="Valor estimado">
              <span className="num">{formatCents(Number(material.estimated_value_cents))}</span>
            </Fact>
            {material.next_expiry && (
              <Fact label="Próxima validade">
                <Expiry date={material.next_expiry} />
              </Fact>
            )}
            {saleLots.length > 0 && (
              <Fact label="Lojinha">
                {saleLots.length === 1 ? "1 lote à venda" : `${saleLots.length} lotes à venda`} ·{" "}
                <span className="num">{saleLots.reduce((sum, row) => sum + row.quantity, 0)}</span> un.
              </Fact>
            )}
            {!material.active && (
              <Fact label="Situação">
                <Badge variant="outline">Inativo</Badge>
              </Fact>
            )}
          </dl>
        </PageHeader>
        {can.move && !can.review && <ReviewNotice />}

        <MaterialStock
          material={material}
          lots={lots}
          units={units}
          locations={locations}
          nextTag={nextTag}
          can={can}
        />

        <MovementReview locations={locations}>
          <SectionCard id="historico">
            <SectionHeader title="Histórico">
              <SectionCount>
                {movements.length === 100
                  ? "últimas 100"
                  : `${movements.length} ${movements.length === 1 ? "movimentação" : "movimentações"}`}
                {pending > 0 && ` · ${pending} para revisar`}
              </SectionCount>
            </SectionHeader>
            {movements.length === 0 ? (
              <EmptyState title="Nenhuma movimentação registrada." />
            ) : (
              <div className="overflow-x-auto">
                <Table className="min-w-[760px]">
                  <TableCaption className="sr-only">Histórico de movimentações do material</TableCaption>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className={cn("w-36")}>Data</TableHead>
                      <TableHead className={cn("w-28")}>Tipo</TableHead>
                      <TableHead className={cn("w-20 text-right")}>Qtd.</TableHead>
                      <TableHead>Detalhe</TableHead>
                      <TableHead className={can.review && pending > 0 ? "w-72" : "w-36"}>Revisão</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movements.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>
                          <When date={timestampBR(row.created_at)} time={timeBR(row.created_at)} />
                        </TableCell>
                        <TableCell className={cn("font-semibold")}>{MOVEMENT_LABELS[row.kind]}</TableCell>
                        <TableCell
                          className={cn(
                            "text-right num",
                            isRefused(row.details) && "text-muted-foreground line-through",
                          )}
                        >
                          {signedQuantity(row) ?? "—"}
                        </TableCell>
                        <TableCell className={cn("whitespace-normal")}>
                          {movementUnit(row) && <span className="num text-muted-foreground">{movementUnit(row)} </span>}
                          <span className="inline-block first-letter:uppercase">
                            {describeMovement(row, pathOf, { units: false })}
                          </span>
                          <SaleEntryLink row={row} canRead={member.can("financeiro:ver-lancamentos")} />
                          {(answerLabel(row.details) || row.notes) && (
                            <span className="block text-xs text-muted-foreground">
                              {[answerLabel(row.details), row.notes].filter(Boolean).join(": ")}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <ReviewStatus
                            row={row}
                            pathOf={pathOf}
                            userId={user.id}
                            canReview={can.review}
                            canAnswer={canAnswerMovement(member)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </MovementReview>
      </PageBody>
    </div>
  );
}

/** "ver lançamento" da venda ou devolução (019), para quem lê o Financeiro. */
function SaleEntryLink({ row, canRead }: { row: Movement; canRead: boolean }) {
  const link = saleLink(row);
  if (!link || !canRead) return null;
  return (
    <>
      {" "}
      ·{" "}
      <Link href={link.href} className="font-medium text-primary hover:underline">
        {link.label}
      </Link>
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-2xs text-muted-foreground">{label}</dt>
      <dd className="m-0">{children}</dd>
    </div>
  );
}
