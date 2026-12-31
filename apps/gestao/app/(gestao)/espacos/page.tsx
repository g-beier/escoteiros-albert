import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { EmptyState } from "@geas/ui/components/empty-state";
import { SectionCard } from "@geas/ui/components/section-card";
import { BookingsDay } from "@/components/bookings/bookings-day";
import { BookingsSchedule } from "@/components/bookings/bookings-schedule";
import { SaturdayPicker } from "@/components/bookings/saturday-picker";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayISO } from "@/lib/associates/model";
import { pageSession } from "@/lib/server/session";
import { bookingsData } from "@/lib/server/tasks/bookings";
import {
  SCHEDULE_WEEKS,
  bookingOwners,
  bookingViews,
  bookingsHref,
  eventsOn,
  parseSaturday,
  saturdaysFrom,
} from "@/lib/tasks/bookings";

export const metadata = { title: "Reserva de espaços" };

/** Reserva dos espaços da sede, aberta a todo membro: um sábado por vez (`?dia=`) ou os próximos (`?ver=programacao`). */
export default async function SpacesPage({ searchParams }: { searchParams: Promise<{ dia?: string; ver?: string }> }) {
  const [{ user, member }, search] = await Promise.all([pageSession(), searchParams]);
  if (!member) return <SetupNeeded email={user.email} />;
  const today = todayISO();
  const schedule = search.ver === "programacao";
  const day = parseSaturday(search.dia, today);
  const days = saturdaysFrom(day, schedule ? SCHEDULE_WEEKS : 1);
  const last = days[days.length - 1];
  const manager = member.can("espacos:reservar-para-todos");
  const data = await bookingsData(member.db, member.groupId, { from: day, to: last });
  const views = bookingViews(data, manager, today);
  const owners = bookingOwners(data);
  const canBook = owners.length > 0 && (manager || day >= today);
  const upcoming = parseSaturday(undefined, today);

  const picker = <SaturdayPicker day={day} last={last} upcoming={upcoming} today={today} schedule={schedule} />;

  return (
    <div className="shell">
      <GestaoHeader current="/espacos" member={member} />
      <PageBody>
        <PageHeader
          title="Reserva de espaços"
          crumbs={[{ label: "Reserva de espaços" }]}
          tabs={
            <SectionTabs
              label="Visão das reservas"
              tabs={[
                { href: bookingsHref(day), label: "Sábado", active: !schedule },
                { href: bookingsHref(day, true), label: "Programação", active: schedule },
              ]}
            />
          }
          description={
            owners.length === 0
              ? "Para reservar, fale com a Diretoria."
              : !schedule && day < today
                ? "Este sábado já passou."
                : undefined
          }
        />
        {schedule ? (
          <BookingsSchedule picker={picker} days={days} bookings={views} events={data.events} upcoming={upcoming} />
        ) : data.spaces.length === 0 ? (
          <SectionCard>
            <EmptyState
              art="start"
              title="Nenhum espaço cadastrado."
              description={
                member.can("espacos:configurar")
                  ? "Cadastre em Espaços da sede, no menu da sua conta."
                  : "Fale com a Diretoria para cadastrar."
              }
            />
          </SectionCard>
        ) : (
          <BookingsDay
            key={day}
            picker={picker}
            day={day}
            spaces={data.spaces}
            bookings={views}
            events={eventsOn(data.events, day)}
            owners={owners}
            canBook={canBook}
            manager={manager}
          />
        )}
      </PageBody>
    </div>
  );
}
