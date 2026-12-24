import type { ReactNode } from "react";
import { Badge } from "@geas/ui/components/badge";
import { Link } from "@geas/ui/components/link";
import { ListCard } from "@geas/ui/components/stat-card";
import { MONTHS } from "@/lib/finance/export/period";
import { ServiceSectionAvatar } from "@/components/tasks/service-section-avatar";
import { BRANCH_COLORS, NO_COLOR } from "@/lib/associates/reports";
import type { SaturdayAgenda } from "@/lib/tasks/home-agenda";

type Attendance = { id: string; label: string | null; going: number; notGoing: number; unanswered: number };

/**
 * O próximo sábado no Início: seção de serviço (avatar no cabeçalho), eventos, quem vai (previsão de presença) e espaços reservados. Quem não
 * vê as Ações (`agenda` nula) tem só a previsão.
 */
export function SaturdayCard({
  date,
  today,
  agenda,
  attendance,
}: {
  date: string;
  today: string;
  agenda: SaturdayAgenda | null;
  attendance: Attendance[];
}) {
  const service = agenda?.serviceSection;
  return (
    <ListCard
      title={date === today ? "Hoje, sábado" : "Próximo sábado"}
      titleId="saturday-title"
      description={`${Number(date.slice(8, 10))} de ${MONTHS[Number(date.slice(5, 7)) - 1].toLowerCase()}`}
      actions={
        agenda && (
          <>
            {agenda.superSaturday && <Badge variant="info">Supersábado</Badge>}
            {service && (
              <ServiceSectionAvatar
                name={service.name}
                color={
                  service.branch in BRANCH_COLORS
                    ? BRANCH_COLORS[service.branch as keyof typeof BRANCH_COLORS]
                    : NO_COLOR
                }
              />
            )}
          </>
        )
      }
    >
      <div className="grid gap-3 px-4 py-3 text-sm">
        {agenda &&
          (agenda.events.length > 0 ? (
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {agenda.events.map((event) => (
                <li key={event.id}>
                  <Link href="/acoes/eventos" className="font-semibold hover:underline">
                    {event.title}
                  </Link>
                  {event.detail && <span className="block text-xs text-muted-foreground">{event.detail}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-muted-foreground">Nenhum evento marcado.</p>
          ))}
        <dl className="m-0 grid gap-2 empty:hidden">
          {attendance.length > 0 && (
            <Fact label="Quem vai">
              {attendance.map((session) => (
                <Link key={session.id} href="/presenca" className="block hover:underline">
                  {attendance.length > 1 && <span className="block text-xs">{session.label ?? "Atividade"}</span>}
                  <span className="num">
                    {session.going} {session.going === 1 ? "vai" : "vão"} · {session.notGoing} não ·{" "}
                    {session.unanswered} sem resposta
                  </span>
                </Link>
              ))}
            </Fact>
          )}
          {agenda && agenda.bookings.length > 0 && (
            <Fact label="Espaços reservados">
              {agenda.bookings.map((booking) => (
                <span key={booking.id} className="block">
                  {booking.space} <span className="num text-muted-foreground">{booking.detail}</span>
                </span>
              ))}
            </Fact>
          )}
        </dl>
      </div>
    </ListCard>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="m-0">{children}</dd>
  </div>
);
