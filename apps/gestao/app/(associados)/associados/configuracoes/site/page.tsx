import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/associates/app-header";
import { AssociatesPublicationForm } from "@/components/associates/publication-form";
import { SettingsTabs, settingsCrumbs } from "@/components/associates/settings-tabs";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { pageSession } from "@/lib/server/session";
import { associatesPublication } from "@/lib/server/site";

/** Configurações › Site: contagem de associados na página Transparência. Editor vê; só o Administrador muda. */
export default async function SiteSettingsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.associates.canReview) notFound();
  const publication = await associatesPublication(member.db, member.groupId);
  return (
    <div className="shell">
      <AppHeader current="/associados/configuracoes/site" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="site" canReview />}
          crumbs={settingsCrumbs("site")}
        />
        <AssociatesPublicationForm {...publication} canEdit={member.associates.canAdmin} />
      </PageBody>
    </div>
  );
}
