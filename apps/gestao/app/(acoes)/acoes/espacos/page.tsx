import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { EmptyState } from "@geas/ui/components/empty-state";
import { PageBody, PageHeader } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { BookingsGrid, type BookingView } from "@/components/tasks/bookings-grid";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import { tasksContext } from "@/lib/server/tasks/context";
import * as eventsData from "@/lib/server/tasks/events";
import { bookingDays } from "@/lib/tasks/bookings";
import { addDays, addMonths, monthOf, monthSlug, monthTitle, parseMonthSlug } from "@/lib/tasks/dates";
import { areaFill, sectionFill } from "@/lib/tasks/labels";

/** Reserva de espaços da sede, mês a mês (`?mes=AAAA-MM`). */
export default async function SpacesPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member);
  const month = parseMonthSlug(search.mes) ?? monthOf(ctx.today);
  const end = addDays(addMonths(month, 1), -1);
  const [spaces, bookings, events] = await Promise.all([
    catalog.spaces(member.db, member.groupId),
    eventsData.bookings(member.db, member.groupId, { from: month, to: end }),
    eventsData.list(member.db, member.groupId, { from: month, to: end }),
  ]);
  const branchOf = new Map(ctx.sections.map((s) => [s.id, s.branch]));
  const sectionName = new Map(ctx.sections.map((s) => [s.id, s.name]));
  const area = new Map(ctx.areas.map((a) => [a.id, a]));
  const ownEvents = events.filter((e) => !e.external);
  const views: BookingView[] = bookings.map((b) => {
    const a = b.areaId ? area.get(b.areaId) : undefined;
    return {
      ...b,
      fill: b.sectionId ? sectionFill(branchOf.get(b.sectionId)) : a ? areaFill(a.color, null) : areaFill("cinza"),
      who: b.sectionId ? (sectionName.get(b.sectionId) ?? "") : (a?.short ?? "Grupo"),
      canEdit: member.tasks.canReview || (member.tasks.canWrite && b.createdBy === member.user.id),
    };
  });
  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);
  return (
    <div className="shell">
      <AppHeader current="/acoes/espacos" member={member} />
      <PageBody>
        <PageHeader
          title={`Reserva de espaços – ${monthTitle(month)}`}
          crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Espaços" }]}
          description={
            member.tasks.canWrite
              ? "Passe o mouse numa célula vazia e clique no + para reservar. Tracejado = pedido, aguardando confirmação."
              : "Seu acesso é de Consulta: só vê."
          }
        >
          <nav className="flex gap-2" aria-label="Meses">
            <Link
              href={`/acoes/espacos?mes=${monthSlug(previous)}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <IconChevronLeft aria-hidden /> Anterior
            </Link>
            <Link
              href={`/acoes/espacos?mes=${monthSlug(next)}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Próximo <IconChevronRight aria-hidden />
            </Link>
          </nav>
        </PageHeader>
        {spaces.length === 0 ? (
          <div className="surface">
            <EmptyState title="Nenhum espaço cadastrado." description="Os espaços ficam em Configurações › Espaços." />
          </div>
        ) : (
          <BookingsGrid
            days={bookingDays(month, ownEvents, bookings)}
            spaces={spaces}
            bookings={views}
            events={ownEvents}
            sections={ctx.sections}
            areas={ctx.areas}
            canWrite={member.tasks.canWrite}
            canReview={member.tasks.canReview}
          />
        )}
      </PageBody>
    </div>
  );
}
