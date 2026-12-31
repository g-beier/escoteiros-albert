import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/associates/app-header";
import { AssociatesPublicationForm } from "@/components/associates/publication-form";
import { SettingsTabs, settingsCrumbs } from "@/components/associates/settings-tabs";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { pageSession } from "@/lib/server/session";
import { associatesPublication } from "@/lib/server/site";

export const metadata = { title: "Configurações: site" };

/** Configurações › Site: contagem de associados na página Transparência. */
export default async function SiteSettingsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("site:publicar-contagem")) notFound();
  const publication = await associatesPublication(member.db, member.groupId);
  return (
    <div className="shell">
      <AppHeader current="/associados/configuracoes/site" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="site" member={member} />}
          crumbs={settingsCrumbs("site")}
        />
        <AssociatesPublicationForm {...publication} />
      </PageBody>
    </div>
  );
}
