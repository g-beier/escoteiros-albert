import type { Metadata } from "next";
import { cache } from "react";
import { canReceiveDebts } from "@/lib/finance/access";
import { notFound, redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { titleCasePt } from "@geas/ui/lib/text";
import { AppHeader } from "@/components/associates/app-header";
import { EnrollmentProgress } from "@/components/associates/enrollment/enrollment-progress";
import { EnrollmentRecord } from "@/components/associates/enrollment/enrollment-record";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { LastListLink } from "@/components/shell/last-list";
import {
  enrollmentFlowHints,
  enrollmentFlowLabels,
  isEnrollmentStepId,
  FINISH_STEP,
} from "@/lib/associates/enrollment";
import { todayISO } from "@/lib/associates/model";
import * as associates from "@/lib/server/associates/associates";
import * as controls from "@/lib/server/associates/controls";
import * as enrollments from "@/lib/server/associates/enrollment";
import { activePaymentMethods, fetchRegistrationSettings } from "@/lib/server/finance/registration";
import { getSession, pageSession, permissionHolderNames } from "@/lib/server/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Uma leitura por requisição, para o título e a página. */
const loadEnrollment = cache(enrollments.get);
const loadAssociate = cache(associates.get);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { member }] = await Promise.all([params, getSession()]);
  const enrollment = member && UUID.test(id) ? await loadEnrollment(member.db, member.groupId, id) : null;
  const associate = member && enrollment && (await loadAssociate(member.db, member.groupId, enrollment.associateId));
  return { title: associate ? `${titleCasePt(associate.name)}: inscrição` : "Inscrição" };
}

/** Andamento de uma inscrição (ou efetivação): retomável; concluída, mostra o registro do que foi feito. */
export default async function EnrollmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ passo?: string }>;
}) {
  const [{ id }, { passo }] = await Promise.all([params, searchParams]);
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("associados:ver-fichas")) redirect("/associados");
  if (!UUID.test(id)) notFound();
  const { db, groupId } = member;
  const enrollment = await loadEnrollment(db, groupId, id);
  if (!enrollment) notFound();
  const today = todayISO();
  const [profile, items, statuses, editors, financeContacts] = await Promise.all([
    loadAssociate(db, groupId, enrollment.associateId),
    controls.items(db, groupId),
    controls.statusesOf(db, enrollment.associateId),
    member.can("controle:editar") ? Promise.resolve([]) : permissionHolderNames(db, groupId, "controle:editar"),
    member.can("financeiro:lancar") ? Promise.resolve([]) : permissionHolderNames(db, groupId, "financeiro:lancar"),
  ]);
  if (!profile) notFound();
  // passo Pagamento: quem lança no Financeiro anota ali mesmo o pagamento e a dívida do registro
  const [settings, methods, launches] = member.can("financeiro:lancar")
    ? await Promise.all([
        fetchRegistrationSettings(db, groupId),
        activePaymentMethods(db, groupId),
        enrollments.registrationLaunches(db, groupId, enrollment.associateId, enrollment.startedAt),
      ])
    : [null, [], []];
  const person = {
    ...profile,
    registration: profile.registration ?? "definitivo",
    provisional_due_on: profile.provisional_due_on ?? null,
  };
  const validityItem = items.find(
    (i) => i.active && i.value_kind === "data" && i.name.trim().toLowerCase() === "validade do registro",
  );
  const validityRow = validityItem && statuses.find((s) => s.item_id === validityItem.id);
  const validity = validityItem
    ? { validUntil: validityRow?.valid_until ?? null, provisional: !validityRow || validityRow.note === "provisório" }
    : null;
  const editable = !enrollment.finishedAt && person.active && member.can("associados:inscrever");
  const title = enrollmentFlowLabels[enrollment.flow];

  return (
    <div className="shell">
      <AppHeader current="/associados" member={member} />
      <PageBody>
        <PageHeader
          title={title}
          description={`${
            enrollment.flow === "efetivacao"
              ? "Etapa 2 de 2 do POP 01."
              : enrollment.modality === "provisorio"
                ? "Etapa 1 de 2 do POP 01."
                : "POP 01, registro definitivo direto."
          } ${enrollmentFlowHints[enrollment.flow]}`}
          crumbs={[
            { label: "Associados", render: <LastListLink scope="associados">Associados</LastListLink> },
            { label: titleCasePt(person.name), href: `/associados/${person.id}` },
            { label: title },
          ]}
          actions={
            <Link href="/ajuda/pops/inscricao-de-jovens" className={buttonVariants({ variant: "outline" })}>
              Ver o POP 01
            </Link>
          }
        />
        {editable ? (
          <EnrollmentProgress
            key={enrollment.id}
            enrollment={enrollment}
            person={person}
            today={today}
            initialStep={passo === FINISH_STEP ? FINISH_STEP : passo && isEnrollmentStepId(passo) ? passo : null}
            canEditControl={member.can("controle:editar")}
            editors={editors}
            finance={{
              canWrite: member.can("financeiro:lancar"),
              canOwe: canReceiveDebts(member),
              contacts: financeContacts,
              methods,
              priceCents:
                (enrollment.flow === "inscricao" && enrollment.modality === "provisorio"
                  ? settings?.provisionalAmountCents
                  : settings?.amountCents) ?? null,
              configured: !!settings?.incomeCategoryId,
              launches,
            }}
            validity={validity}
          />
        ) : (
          <EnrollmentRecord enrollment={enrollment} person={person} today={today} />
        )}
      </PageBody>
    </div>
  );
}
