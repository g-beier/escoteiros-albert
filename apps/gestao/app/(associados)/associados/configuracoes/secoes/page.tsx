import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/associates/app-header";
import { SectionsManager } from "@/components/associates/sections-manager";
import { SettingsTabs, settingsCrumbs } from "@/components/associates/settings-tabs";
import { SetupNeeded } from "@/components/shell/setup-needed";
import * as sections from "@/lib/server/associates/sections";
import { pageSession } from "@/lib/server/session";

export default async function SectionsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const canEdit = member.associates.canReview;
  const [catalog, counts, preview] = await Promise.all([
    sections.catalog(member.db, member.groupId),
    sections.activeCounts(member.db, member.groupId),
    canEdit ? sections.deletePreview(member.db, member.groupId) : Promise.resolve(undefined),
  ]);

  return (
    <div className="shell">
      <AppHeader current="/associados/configuracoes/secoes" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="secoes" canReview={member.associates.canReview} />}
          crumbs={settingsCrumbs("secoes")}
          description={
            canEdit
              ? "Seções de cada ramo e as equipes (matilhas, patrulhas) dos ramos que se dividem, com os jovens e os escotistas ativos. Inativas deixam de aparecer nos cadastros, passagens e funções. Excluir transfere tudo o que a seção tem (associados, funções, ações…) para outra do mesmo ramo."
              : "Seções de cada ramo e as equipes dos ramos que se dividem. Só Editores do Associados alteram."
          }
        />
        <SectionsManager {...catalog} counts={counts} canEdit={canEdit} deletePreview={preview} />
      </PageBody>
    </div>
  );
}
