import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { AppHeader } from "@/components/associates/app-header";
import { NewVolunteerWizard } from "@/components/associates/volunteer/new-volunteer";
import { OpenVolunteers } from "@/components/associates/volunteer/volunteer-list";
import { LastListLink } from "@/components/shell/last-list";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayISO } from "@/lib/associates/model";
import { people, quarantinedNames } from "@/lib/server/associates/enrollment";
import { open } from "@/lib/server/associates/volunteer";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Inscrição de voluntário" };

/** Assistente do POP 03: a entrevista de um novo voluntário e os que estão em andamento. */
export default async function NewVolunteerPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("associados:inscrever")) redirect("/associados");
  const { db, groupId } = member;
  const today = todayISO();
  const [everyone, quarantined, volunteers] = await Promise.all([
    people(db, groupId),
    quarantinedNames(db, groupId),
    open(db, groupId),
  ]);
  return (
    <div className="shell">
      <AppHeader current="/associados" member={member} />
      <PageBody>
        <PageHeader
          title="Inscrição de voluntário"
          crumbs={[
            { label: "Associados", render: <LastListLink scope="associados">Associados</LastListLink> },
            { label: "Inscrição de voluntário" },
          ]}
          description="Passo a passo do POP 03, da entrevista ao começo da experiência."
          actions={
            <Link href="/ajuda/pops/inscricao-de-voluntarios" className={buttonVariants({ variant: "outline" })}>
              Ver o POP 03
            </Link>
          }
        />
        <OpenVolunteers volunteers={volunteers} today={today} />
        <NewVolunteerWizard today={today} people={everyone} quarantined={quarantined} />
      </PageBody>
    </div>
  );
}
