import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/associates/app-header";
import { AttendanceSettings } from "@/components/associates/attendance/attendance-settings";
import { SettingsTabs, settingsCrumbs } from "@/components/associates/settings-tabs";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { attendanceYears } from "@/lib/associates/attendance";
import { todayISO } from "@/lib/associates/model";
import * as attendance from "@/lib/server/associates/attendance";
import { pageSession } from "@/lib/server/session";

/**
 * Configurações › Frequência (071): período de atividades dos jovens por ano (a grade mostra só os sábados dele) e o
 * percentual de presença abaixo do qual a grade dos adultos destaca. Todos veem; o Editor altera.
 */
export default async function AttendanceSettingsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const canEdit = member.associates.canReview;
  const settings = await attendance.settings(db, groupId);
  const years = attendanceYears(
    todayISO(),
    settings.periods.map((p) => p.year),
  );

  return (
    <div className="shell">
      <AppHeader current="/associados/configuracoes/frequencia" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="frequencia" canReview={canEdit} />}
          crumbs={settingsCrumbs("frequencia")}
        />
        <AttendanceSettings
          years={years}
          periods={settings.periods}
          highlight={settings.adultHighlightPct}
          canEdit={canEdit}
        />
      </PageBody>
    </div>
  );
}
