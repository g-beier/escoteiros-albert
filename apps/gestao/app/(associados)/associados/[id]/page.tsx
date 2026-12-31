import type { Metadata } from "next";
import { cache } from "react";
import { RegistrationReview } from "@/components/associates/registration-review";
import { pendingRegistrationReview } from "@/lib/server/associates/registration-reviews";
import { titleCasePt, upperCaseName } from "@geas/ui/lib/text";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { notFound } from "next/navigation";
import { IconPencil, IconPlugConnectedX } from "@tabler/icons-react";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { PageBody } from "@geas/ui";
import { Badge } from "@geas/ui/components/badge";
import { buttonVariants } from "@geas/ui/components/button";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { AssociateFact, AssociatePageHeader } from "@/components/associates/associate-page-header";
import { AppHeader } from "@/components/associates/app-header";
import { ProvisionalBadge } from "@/components/associates/provisional-badge";
import { AssociateActions } from "@/components/associates/associate-actions";
import { AssociateControls } from "@/components/associates/associate-controls";
import { AssociateFunctions } from "@/components/associates/associate-functions";
import { AssociateRelatives } from "@/components/associates/associate-relatives";
import { ReviewNotice } from "@/components/associates/review-notice";
import { TransitionNotice } from "@/components/associates/transition-notice";
import { LifeCard } from "@/components/associates/life/life-card";
import { FeeSummaryCard, type FeeSummary } from "@/components/associates/fee-summary-card";
import { currentYear } from "@/lib/finance/filters";
import { canSeeFeeNames } from "@/lib/finance/access";
import { fetchFeeYear, type FeeYear } from "@/lib/server/finance/fees";
import { lifeMismatch, lifeSummary } from "@/lib/associates/scout-life";
import * as lifeData from "@/lib/server/associates/scout-life";
import { provisionalState, transitionOf, transitionWindow } from "@/lib/associates/alerts";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { associateAudiences } from "@/lib/associates/controls";
import {
  activityPeriods,
  ageInYears,
  ageLabel,
  branchLabels,
  registrationLabels,
  todayISO,
  type AssociateMove,
  type AssociateMovement,
} from "@/lib/associates/model";
import { dateBR, monthYearBR } from "@/lib/format";
import * as associates from "@/lib/server/associates/associates";
import * as controls from "@/lib/server/associates/controls";
import * as functionsData from "@/lib/server/associates/functions";
import * as relativesData from "@/lib/server/associates/relatives";
import * as sectionsData from "@/lib/server/associates/sections";
import { leaveContext } from "@/lib/server/associates/leaving";
import { pendingOwners, removalProgress } from "@/lib/associates/leaving";
import * as trainingData from "@/lib/server/associates/training";
import { TrainingCard } from "@/components/associates/training/training-card";
import { inPlan, planRows, trainingYearOf, yearRows } from "@/lib/associates/training";
import { canReviewRenewal, hasRecord } from "@/lib/associates/access";
import { getSession, pageSession } from "@/lib/server/session";
import * as enrollmentsData from "@/lib/server/associates/enrollment";
import { EnrollmentCard, EnrollmentHistory } from "@/components/associates/enrollment/enrollment-card";
import { pendingOf } from "@/lib/associates/enrollment";
import { VolunteerCard } from "@/components/associates/volunteer/volunteer-list";
import * as volunteersData from "@/lib/server/associates/volunteer";

/** Uma leitura por requisição, para o título e a página. */
const loadAssociate = cache(associates.get);

/** Aba do navegador com o nome da pessoa: várias fichas abertas ficam identificáveis. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { member }] = await Promise.all([params, getSession()]);
  const associate = member && /^[0-9a-f-]{36}$/i.test(id) ? await loadAssociate(member.db, member.groupId, id) : null;
  return { title: associate ? titleCasePt(associate.name) : "Ficha" };
}

/**
 * Ficha do associado, o único lugar com entrada, passagens e histórico: dados (jovem: período de transição do ramo;
 * escotista: seções), funções (só adultos), familiares (jovens), controle de dados, passagens e períodos de
 * atividade; ações Passagem (só jovens), Desligar e Reingressar.
 */
export default async function AssociateDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const associate = await loadAssociate(db, groupId, id);
  if (!associate) notFound();
  // só com a lista (ou o jovem de outra seção): nome, ramo, seção, equipe e funções
  const full = hasRecord(associate);
  const youth = associate.branch !== "adulto";
  const today = todayISO();
  const trainingYear = trainingYearOf(null, today);
  const [
    { moves, movements },
    catalog,
    functions,
    items,
    statuses,
    links,
    life,
    relatives,
    people,
    renewalReview,
    enrollmentList,
    feeYear,
    training,
    volunteerList,
  ] = await Promise.all([
    associates.history(db, id),
    sectionsData.catalog(db, groupId),
    functionsData.listOf(db, id),
    controls.items(db, groupId),
    controls.statusesOf(db, id),
    relativesData.linksOf(db, id),
    lifeData.ofAssociate(db, id),
    full && youth ? relativesData.list(db, groupId) : Promise.resolve([]),
    full && youth ? associates.list(db, groupId) : Promise.resolve([]),
    pendingRegistrationReview(db, id),
    enrollmentsData.ofAssociate(db, groupId, id),
    // mensalidades do ano, só para ver (quem lê o Financeiro); a grade do grupo é a mesma conta da tela de Mensalidades
    canSeeFeeNames(member) ? fetchFeeYear(db, groupId, currentYear()) : Promise.resolve(null),
    youth || !member.can("formacao:ver")
      ? Promise.resolve(null)
      : Promise.all([trainingData.adults(db, groupId, today), trainingData.courses(db, groupId)]),
    full ? volunteersData.ofAssociate(db, groupId, id) : Promise.resolve([]),
  ]);
  const audiences = associateAudiences(associate.branch);
  const age = ageInYears(associate.birth_date, today);
  const periods = activityPeriods(movements).reverse();
  const sectionName = new Map(catalog.sections.map((s) => [s.id, s.name]));
  const patrolName = new Map(catalog.patrols.map((p) => [p.id, p.name]));
  const where = (branch: AssociateMove["from_branch"], sectionId: string | null, patrolId?: string | null) =>
    [
      branchLabels[branch],
      sectionId && (sectionName.get(sectionId) ?? "seção removida"),
      patrolId && patrolName.get(patrolId),
    ]
      .filter(Boolean)
      .join(" › ");
  const canEdit = member.can("associados:editar-cadastro");
  const canMove = member.can("associados:movimentar");
  const canDelete = member.can("associados:excluir");
  // desligado com acesso ainda "a remover" (dele ou de responsável que saiu junto): quem edita o controle retoma o assistente
  const leaveGroups =
    full && member.can("controle:editar") && !associate.active ? (await leaveContext(db, groupId, [id])).groups : null;
  const removal = leaveGroups ? removalProgress(leaveGroups) : null;
  const owners = leaveGroups ? pendingOwners(leaveGroups) : null;
  const transition = transitionOf(associate, today);
  const provisional = provisionalState(associate, today);
  const currentEnrollments = enrollmentList.filter((entry) => !entry.finishedAt);
  const enrollmentHistory = enrollmentList.filter((entry) => entry.finishedAt);
  const showEnrollment = full && youth && associate.active;
  const awaitingConfirmation =
    showEnrollment && associate.registration === "provisorio" && currentEnrollments.length === 0;
  // quem saiu não tem transição pela frente
  const span = full && youth && associate.active ? transitionWindow(associate) : null;
  const lifeNow = lifeSummary({
    periods: life.periods,
    promiseDate: associate.promise_date,
    records: life.stars,
    exclusions: life.exclusions,
    today,
  });
  const trainingAdult = training?.[0].find((a) => a.id === id);
  const mismatch = lifeMismatch({ associate, periods: life.periods, functions, moves, movements, today });

  return (
    <div className="shell">
      <AppHeader current={`/associados/${id}`} member={member} />
      <PageBody width="narrow">
        <AssociatePageHeader
          associate={associate}
          view="ficha"
          description={full ? (associate.notes ?? undefined) : "Você vê só os dados da lista, sem a ficha."}
          lifeTab={full}
          notices={
            removal && removal.pending > 0 ? (
              <AttentionLink
                href={`/associados/desligamento?id=${id}`}
                icon={<IconPlugConnectedX />}
                title="Retomar o assistente de desligamento"
              >
                {removal.pending} {removal.pending === 1 ? "acesso a remover" : "acessos a remover"}
                {/* o Controle de dados do perfil não mostra o acesso do responsável: diz de quem é */}
                {owners &&
                  owners.relatives.length > 0 &&
                  ` (${owners.self ? "inclui " : ""}${owners.relatives.join(", ")})`}
              </AttentionLink>
            ) : undefined
          }
          actions={
            <>
              {canEdit && (
                <Link href={`/associados/${id}/editar`} className={buttonVariants({ variant: "outline", size: "lg" })}>
                  <IconPencil data-icon="inline-start" /> Editar
                </Link>
              )}
              {(canMove || canDelete) && (
                <AssociateActions
                  associate={associate}
                  catalog={catalog}
                  today={today}
                  canMove={canMove}
                  canDelete={canDelete}
                />
              )}
            </>
          }
        >
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4 lg:grid-cols-5">
            <AssociateFact label="Situação">
              {associate.active ? (
                <Badge variant="outline" className="border-success/30 bg-success-soft text-success">
                  Ativo
                </Badge>
              ) : (
                <Badge variant="outline">Desligado{associate.left_on && ` em ${dateBR(associate.left_on)}`}</Badge>
              )}
            </AssociateFact>
            <AssociateFact label="Registro">
              {associate.registration ? registrationLabels[associate.registration] : "—"}
            </AssociateFact>
            {youth && (
              <>
                <AssociateFact label="Ramo">{branchLabels[associate.branch]}</AssociateFact>
                <AssociateFact label="Seção">{associate.section ?? "—"}</AssociateFact>
              </>
            )}
            {associate.patrol && <AssociateFact label="Equipe">{associate.patrol}</AssociateFact>}
            {full && (
              <AssociateFact label="Nascimento">
                {associate.birth_date ? (
                  <>
                    <span className="num">{dateBR(associate.birth_date)}</span>{" "}
                    <span className="text-muted-foreground">({ageLabel(age)})</span>
                  </>
                ) : (
                  "—"
                )}
              </AssociateFact>
            )}
            {associate.nickname && <AssociateFact label="Apelido">{titleCasePt(associate.nickname)}</AssociateFact>}
            {provisional && (
              <AssociateFact label="Prazo do registro provisório">
                <span className="num">{dateBR(provisional.dueOn)}</span>{" "}
                {provisional.level !== "em_dia" && <ProvisionalBadge state={provisional} />}
              </AssociateFact>
            )}
            {full && (
              <>
                <AssociateFact label="Promessa">
                  <span className="num">{associate.promise_date ? dateBR(associate.promise_date) : "—"}</span>
                </AssociateFact>
                <AssociateFact label="Entrada no grupo">
                  <span className="num">{associate.joined_on ? dateBR(associate.joined_on) : "—"}</span>
                </AssociateFact>
              </>
            )}
            {span && (
              <AssociateFact label={associate.branch === "pioneiro" ? "Período de partida" : "Período de transição"}>
                <span className="num" title={`${span.rule.label}: de ${dateBR(span.warnOn)} a ${dateBR(span.dueOn)}`}>
                  {monthYearBR(span.warnOn)} – {monthYearBR(span.dueOn)}
                </span>
              </AssociateFact>
            )}
          </dl>
        </AssociatePageHeader>

        {associate.review_status === "para_revisar" && (
          <ReviewNotice associateId={id} canEdit={member.can("associados:revisar-cadastro")} />
        )}
        {transition && (
          <TransitionNotice
            associateId={id}
            transition={transition}
            branch={associate.branch}
            canEdit={canMove}
            today={today}
          />
        )}

        <VolunteerCard volunteers={volunteerList} today={today} />

        {showEnrollment && (currentEnrollments.length > 0 || awaitingConfirmation) && (
          <EnrollmentCard
            associateId={id}
            inProgress={currentEnrollments.map((entry) => ({
              id: entry.id,
              flow: entry.flow,
              next: pendingOf(entry, associate, today)[0]?.label ?? null,
            }))}
            awaitingConfirmation={awaitingConfirmation}
            provisionalDueOn={associate.provisional_due_on ?? null}
            canStart={member.can("associados:inscrever")}
          />
        )}

        {full && (
          <LifeCard
            associateId={id}
            periods={life.periods}
            exclusions={life.exclusions}
            summary={lifeNow}
            mismatch={mismatch}
            canEdit={member.can("associados:editar-vida-escoteira")}
            canWrite={canEdit}
            today={today}
          />
        )}

        {!youth && (
          <AssociateFunctions
            associateId={id}
            associateName={associate.name}
            functions={functions}
            sections={catalog.sections}
            canEdit={canEdit}
            today={today}
          />
        )}

        {training && trainingAdult && inPlan(trainingAdult) && (
          <TrainingCard
            adult={trainingAdult}
            all={training[0]}
            rows={yearRows(planRows([trainingAdult], training[1], today), trainingYear, today).filter(
              (row) => row.associateId === id,
            )}
            year={trainingYear}
          />
        )}

        {full && (youth || links.length > 0) && (
          <AssociateRelatives
            associate={{ id, name: associate.name }}
            selfPayer={associate.branch === "pioneiro"}
            links={links}
            relatives={relatives}
            canEdit={canEdit && youth}
            associates={people
              .filter((p) => p.active)
              .map((p) => ({
                value: p.id,
                name: p.name,
                label: `${upperCaseName(p.name)} (${branchLabels[p.branch]})`,
              }))}
          />
        )}

        {feeYear && <FeeSummaryCard {...feeSummary(feeYear, id)} />}

        {renewalReview && (
          <RegistrationReview
            review={renewalReview}
            canReview={canReviewRenewal(member)}
            canReadEntry={member.can("financeiro:ver-lancamentos")}
          />
        )}

        {member.can("controle:ver") && (
          <AssociateControls
            associate={{ id, name: associate.name, active: associate.active }}
            audiences={audiences}
            items={items}
            rows={statuses}
            canEdit={member.can("controle:editar")}
            today={today}
          />
        )}

        {full && (
          <>
            <SectionCard>
              <SectionHeader title="Passagens" description="Passagens de um ramo para o seguinte.">
                <SectionCount>
                  {moves.length} {moves.length === 1 ? "passagem" : "passagens"}
                </SectionCount>
              </SectionHeader>
              {moves.length === 0 ? (
                <EmptyState title="Nenhuma passagem registrada." />
              ) : (
                <Table className="min-w-0 table-fixed">
                  <TableCaption className="sr-only">Passagens do associado</TableCaption>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-24 sm:w-28">Data</TableHead>
                      <TableHead>De</TableHead>
                      <TableHead>Para</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {moves.map((move) => (
                      <TableRow key={move.id}>
                        <TableCell className="num">{dateBR(move.move_date)}</TableCell>
                        <TableCell className="wrap-anywhere whitespace-normal text-muted-foreground">
                          {where(move.from_branch, move.from_section_id)}
                        </TableCell>
                        <TableCell className="wrap-anywhere whitespace-normal">
                          {where(move.to_branch, move.to_section_id, move.to_patrol_id)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </SectionCard>

            <SectionCard>
              <SectionHeader
                title="Períodos no grupo"
                description="Cada entrada (ou reingresso) até o desligamento seguinte."
              >
                <SectionCount>
                  {periods.length} {periods.length === 1 ? "período" : "períodos"}
                </SectionCount>
              </SectionHeader>
              {periods.length === 0 ? (
                <EmptyState title="Nenhuma entrada registrada." />
              ) : (
                <Table className="min-w-0 table-fixed">
                  <TableCaption className="sr-only">Períodos de atividade do associado</TableCaption>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Entrada</TableHead>
                      <TableHead>Desligamento</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {periods.map((period, index) => (
                      <TableRow key={period.start?.id ?? period.end?.id ?? index}>
                        <TableCell className="wrap-anywhere whitespace-normal">
                          <Movement movement={period.start} empty="sem registro" />
                        </TableCell>
                        <TableCell className="wrap-anywhere whitespace-normal">
                          <Movement movement={period.end} empty="em atividade" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </SectionCard>
          </>
        )}
        <EnrollmentHistory
          enrollments={enrollmentHistory.map(({ id, flow, modality, finishedAt, outcome }) => ({
            id,
            flow,
            modality,
            finishedAt,
            outcome,
          }))}
        />
      </PageBody>
    </div>
  );
}

function Movement({ movement, empty }: { movement: AssociateMovement | null; empty: string }) {
  if (!movement) return <span className="text-muted-foreground">{empty}</span>;
  return (
    <>
      <span className="num">{dateBR(movement.movement_date)}</span>
      {movement.reason && <span className="ml-2 text-muted-foreground">{movement.reason}</span>}
    </>
  );
}

/** Cartão de mensalidades da ficha: a linha do associado e o valor do mês dele (individual > irmão > ano). */
function feeSummary(data: FeeYear, id: string): FeeSummary {
  const individual = data.individualPrices[id];
  const sibling = data.siblingPrices[id];
  const monthlyCents = individual?.monthlyCents ?? sibling?.monthlyCents ?? data.price?.monthlyCents ?? null;
  const monthlyNote = individual
    ? individual.reason || "valor individual"
    : sibling && data.price && sibling.monthlyCents !== data.price.monthlyCents
      ? `desconto de irmão (${sibling.rank}º)`
      : null;
  return {
    year: data.year,
    row: data.rows.find((r) => r.associate.id === id) ?? null,
    monthlyCents,
    monthlyNote,
    payer: data.payers[id]?.name ?? null,
  };
}
