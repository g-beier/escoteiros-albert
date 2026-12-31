import type { Metadata } from "next";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { titleCasePt } from "@geas/ui/lib/text";
import { AppHeader } from "@/components/associates/app-header";
import { VolunteerWizard } from "@/components/associates/volunteer/volunteer-progress";
import { VolunteerRecord } from "@/components/associates/volunteer/volunteer-record";
import { LastListLink } from "@/components/shell/last-list";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { isFunctionActive } from "@/lib/associates/controls";
import { todayISO } from "@/lib/associates/model";
import { isVolunteerStepKey } from "@/lib/associates/volunteer";
import { canReceiveDebts } from "@/lib/finance/access";
import * as enrollments from "@/lib/server/associates/enrollment";
import * as functions from "@/lib/server/associates/functions";
import * as sections from "@/lib/server/associates/sections";
import * as training from "@/lib/server/associates/training";
import * as volunteers from "@/lib/server/associates/volunteer";
import { activePaymentMethods, fetchRegistrationSettings } from "@/lib/server/finance/registration";
import { getSession, pageSession, permissionHolderNames } from "@/lib/server/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Uma leitura por requisição, para o título e a página. */
const loadVolunteer = cache(volunteers.get);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { member }] = await Promise.all([params, getSession()]);
  const volunteer = member && UUID.test(id) ? await loadVolunteer(member.db, member.groupId, id) : null;
  return { title: volunteer ? `${titleCasePt(volunteer.name)}: inscrição de voluntário` : "Inscrição de voluntário" };
}

/** Andamento de um voluntário (POP 03): retomável; concluído, mostra o registro do que foi feito. */
export default async function VolunteerPage({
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
  const volunteer = await loadVolunteer(db, groupId, id);
  if (!volunteer) notFound();
  const today = todayISO();
  const editable = !volunteer.finishedAt && member.can("associados:inscrever");

  return (
    <div className="shell">
      <AppHeader current="/associados" member={member} />
      <PageBody>
        <PageHeader
          title="Inscrição de voluntário"
          crumbs={[
            { label: "Associados", render: <LastListLink scope="associados">Associados</LastListLink> },
            ...(volunteer.associateId
              ? [{ label: titleCasePt(volunteer.name), href: `/associados/${volunteer.associateId}` }]
              : []),
            { label: "Inscrição de voluntário" },
          ]}
          actions={
            <Link href="/ajuda/pops/inscricao-de-voluntarios" className={buttonVariants({ variant: "outline" })}>
              Ver o POP 03
            </Link>
          }
        />
        {editable ? <Progress /> : <VolunteerRecord volunteer={volunteer} />}
      </PageBody>
    </div>
  );

  async function Progress() {
    const canControl = member!.can("controle:editar");
    const canFinance = member!.can("financeiro:lancar");
    const canTrain = member!.can("formacao:editar");
    const { associateId } = volunteer!;
    const [people, catalog, held, editors, contacts, settings, methods, launches, adults] = await Promise.all([
      enrollments.people(db, groupId),
      sections.catalog(db, groupId),
      associateId ? functions.listOf(db, associateId) : [],
      canControl ? [] : permissionHolderNames(db, groupId, "controle:editar"),
      canFinance ? [] : permissionHolderNames(db, groupId, "financeiro:lancar"),
      canFinance ? fetchRegistrationSettings(db, groupId) : null,
      canFinance ? activePaymentMethods(db, groupId) : [],
      canFinance && associateId ? enrollments.registrationLaunches(db, groupId, associateId, volunteer!.startedAt) : [],
      canTrain && associateId ? training.adults(db, groupId, today) : [],
    ]);
    return (
      <VolunteerWizard
        // cadastrar volta a esta mesma página no passo Registro: monta de novo para ir a ele
        key={volunteer!.enrolledOn ? "cadastrado" : "candidato"}
        volunteer={volunteer!}
        today={today}
        initialStep={passo && isVolunteerStepKey(passo) ? passo : null}
        canEditControl={canControl}
        editors={editors}
        finance={{
          canWrite: canFinance,
          canOwe: canReceiveDebts(member!),
          contacts,
          methods,
          priceCents: settings?.amountCents ?? null,
          configured: !!settings?.incomeCategoryId,
          launches,
        }}
        adults={people.filter((p) => p.active && p.branch === "adulto").map(({ id, name }) => ({ id, name }))}
        sections={catalog.sections}
        functions={held.filter((fn) => isFunctionActive(fn, today))}
        advisor={canTrain ? { id: adults.find((a) => a.id === associateId)?.advisorId ?? null } : null}
      />
    );
  }
}
