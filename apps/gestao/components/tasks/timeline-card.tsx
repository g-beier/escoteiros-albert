"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { IconExternalLink, IconX } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { Popover, PopoverContent, PopoverTitle } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { loadTrackingCards } from "@/app/(acoes)/acoes/actions";
import { EventDialog } from "@/components/tasks/event-dialog";
import { useEventCancel } from "@/components/tasks/task-moves";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { TrackingButton } from "@/components/tasks/tracking-dialog";
import { dayMonth, fromToday, longDates, longDay } from "@/lib/tasks/dates";
import { holidaySaturdays } from "@/lib/tasks/holidays";
import { commentsLabel } from "@/lib/tasks/comments";
import { eventDatesLabel, joinPt } from "@/lib/tasks/labels";
import { PART_MODE_LABELS, pendingLabel, personShortName, type EventRow, type TaskRow } from "@/lib/tasks/model";
import type { TimelineItem } from "@/lib/tasks/timeline";

type Anchor = { getBoundingClientRect: () => DOMRect };
type OpenCard = (item: TimelineItem, trigger: HTMLElement, anchor: Anchor) => void;

const CardContext = createContext<OpenCard>(() => {});

const CARD_TRIGGER = "[data-event-card]";
/** Rolagem que já afasta o cartão do evento (menos que isso é o ajuste do foco). */
const SCROLL_TO_CLOSE = 24;

const cardTrigger = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>(CARD_TRIGGER) : null;

/**
 * O cartão de detalhes do Calendário: **um só** para a tela inteira, aberto por clique, toque ou Enter (nunca ao passar
 * o mouse) junto do ponteiro. Abrir outro evento troca o conteúdo; clicar fora, rolar a grade, Esc ou o mesmo evento
 * fecham. Um popover por evento deixava vários abertos e perdidos pela tela.
 *
 * Também cuida do teclado (setas entre os eventos de um órgão, uma parada de Tab por órgão).
 */
export function TimelineCards({
  context,
  year,
  editableIds,
  canCancel,
  children,
}: {
  context: TaskFormContext;
  year: number;
  /** Eventos que quem vê pode editar. */
  editableIds: string[];
  /** Pode cancelar eventos do ano, e desfazer (`canCancelEvent`). */
  canCancel: boolean;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  // o conteúdo fica até a animação de saída acabar; `open` diz se está aberto
  const [shown, setShown] = useState<{ item: TimelineItem; anchor: Anchor } | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<{ event: EventRow; task?: TaskRow } | null>(null);
  const [loadingEdit, startEdit] = useTransition();
  const editable = useMemo(() => new Set(editableIds), [editableIds]);

  const current = useRef<string | null>(null);
  const close = useCallback(() => {
    current.current = null;
    setOpen(false);
  }, []);
  const openCard = useCallback<OpenCard>(
    (item, element, anchor) => {
      if (current.current === item.id && trigger.current === element) return close();
      current.current = item.id;
      trigger.current = element;
      setShown({ item, anchor });
      setOpen(true);
    },
    [close],
  );

  useEffect(() => {
    const scroller = root.current?.closest<HTMLElement>(".shell");
    if (!open || !scroller) return;
    const from = { left: scroller.scrollLeft, top: scroller.scrollTop };
    const onScroll = () => {
      const moved = Math.abs(scroller.scrollLeft - from.left) + Math.abs(scroller.scrollTop - from.top);
      if (moved > SCROLL_TO_CLOSE) close();
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [open, shown, close]);

  const onKeyDown = (event: KeyboardEvent) => {
    const from = cardTrigger(event.target);
    const list = from?.closest("[data-event-list]");
    if (!from || !list) return;
    const all = [...list.querySelectorAll<HTMLElement>(CARD_TRIGGER)];
    const index = all.indexOf(from);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: all.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = all[Math.min(all.length - 1, Math.max(0, next))];
    target.focus({ preventScroll: true });
  };

  const edit = (item: TimelineItem) => {
    const event = context.events.find((e) => e.id === item.eventId);
    if (!event) return;
    if (!item.prepTaskId) {
      close();
      setEditing({ event });
      return;
    }
    // a página não leva as ações inteiras: pede a do evento, que o mesmo diálogo edita
    const taskId = item.prepTaskId;
    startEdit(async () => {
      const result = await loadTrackingCards({ taskId });
      if (!result.cards) {
        toast.error(result.error ?? "Não foi possível abrir o evento. Tente de novo.");
        return;
      }
      close();
      setEditing({ event, task: result.cards[0]!.card.task });
    });
  };

  return (
    <CardContext.Provider value={openCard}>
      <div
        ref={root}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          const target = cardTrigger(event.target);
          const list = target?.closest("[data-event-list]");
          if (!target || !list) return;
          for (const other of list.querySelectorAll<HTMLElement>(CARD_TRIGGER))
            other.tabIndex = other === target ? 0 : -1;
          // pelo teclado, a grade vai até a data do evento (a peça pode ter meses de preparação)
          if (target.matches(":focus-visible"))
            target.querySelector("[data-event-name]")?.scrollIntoView({ block: "nearest", inline: "center" });
        }}
      >
        {children}
      </div>
      <Popover
        open={open}
        onOpenChange={(next, details) => {
          if (next) return;
          // clicar em outro evento troca o cartão (ou fecha, se for o mesmo): quem decide é o clique dele
          const { reason, event } = details;
          if (reason === "outside-press" && cardTrigger(event.target)) return;
          if (reason === "focus-out" && cardTrigger((event as FocusEvent).relatedTarget)) return;
          close();
        }}
      >
        <PopoverContent
          anchor={shown?.anchor}
          align="start"
          collisionPadding={8}
          finalFocus={() => trigger.current}
          className="max-h-[calc(100dvh-1rem)] w-92 max-w-[calc(100vw-1rem)] gap-0 overflow-y-auto p-0 text-xs"
        >
          {shown && (
            <CardBody
              item={shown.item}
              context={context}
              year={year}
              close={close}
              returnFocus={() => trigger.current as HTMLButtonElement | null}
              onEdit={editable.has(shown.item.eventId) ? () => edit(shown.item) : undefined}
              editPending={loadingEdit}
              canRestore={canCancel && shown.item.cancelled}
            />
          )}
        </PopoverContent>
      </Popover>
      {editing && (
        <EventDialog
          open
          onOpenChange={(next) => !next && setEditing(null)}
          context={context}
          organizers={context.organizers}
          event={editing.event}
          task={editing.task}
        />
      )}
    </CardContext.Provider>
  );
}

const RED = "font-semibold text-destructive";

/** Um dado do cartão; sem conteúdo, a linha não aparece. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 grid gap-1 font-medium wrap-anywhere">{children}</dd>
    </>
  );
}

const Detail = ({ children }: { children: ReactNode }) => (
  <span className="block font-normal text-muted-foreground">{children}</span>
);

/** Nomes de quem responde por uma área; muitos viram a contagem. */
const MAX_NAMES = 6;

function CardBody({
  item,
  context,
  year,
  close,
  returnFocus,
  onEdit,
  editPending,
  canRestore,
}: {
  item: TimelineItem;
  context: TaskFormContext;
  year: number;
  close: () => void;
  returnFocus: () => HTMLButtonElement | null;
  onEdit?: () => void;
  editPending: boolean;
  canRestore: boolean;
}) {
  const { restore, pending: restoring } = useEventCancel(close);
  const { areas, adults, today } = context;
  // a definir: só o campo em vermelho
  const pending = (field: TimelineItem["pending"][number]) => item.pending.includes(field);
  const nameOf = (id: string) => {
    const adult = adults.find((a) => a.id === id);
    return adult && personShortName(adult.name);
  };
  const members = (areaId: string | null) => {
    const names = (areas.find((a) => a.id === areaId)?.memberIds ?? []).map(nameOf).filter((n) => n !== undefined);
    return names.length > MAX_NAMES ? `${names.length} integrantes` : joinPt(names);
  };
  const last = item.parts.reduce(
    (max, p) => ((p.endsOn ?? p.startsOn) > max ? (p.endsOn ?? p.startsOn) : max),
    item.endsOn ?? item.startsOn,
  );
  const dates = longDates(
    [{ startsOn: item.startsOn, endsOn: item.parts.length ? last : item.endsOn }, ...item.alternatives],
    year,
  );
  const saturdays = item.holiday ? holidaySaturdays(item) : [];
  const actions = item.linkedActions.length + (item.prepTaskId ? 1 : 0);
  const closed = item.registrationUntil && today && item.registrationUntil < today;
  const rows = [
    item.parts.length > 0 && (
      <Row key="parts" label="Partes">
        {item.parts.map((part, index) => (
          <span key={index}>
            {PART_MODE_LABELS[part.mode]}
            <Detail>
              {longDates([part], year)}
              {part.location && ` · ${part.location}`}
            </Detail>
          </span>
        ))}
      </Row>
    ),
    (item.location || pending("local")) && (
      <Row key="location" label="Local">
        <span className={cn(pending("local") && RED)}>
          {[item.location, pending("local") && "a definir"].filter(Boolean).join(", ")}
        </span>
      </Row>
    ),
    pending("horario") && (
      <Row key="time" label="Horário">
        <span className={RED}>a definir</span>
      </Row>
    ),
    (item.theme || pending("tema")) && (
      <Row key="theme" label="Tema">
        <span className={cn(pending("tema") && RED)}>
          {[item.theme, pending("tema") && "a definir"].filter(Boolean).join(", ")}
        </span>
      </Row>
    ),
    (item.responsibles.length > 0 || pending("responsavel")) && (
      <Row key="responsibles" label={item.responsibles.length > 1 ? "Responsáveis" : "Responsável"}>
        {item.responsibles.map((r) => (
          <span key={r.areaId ?? r.associateId ?? r.label}>
            {r.associateId ? personShortName(r.name) : r.name}
            {members(r.areaId) && <Detail>{members(r.areaId)}</Detail>}
          </span>
        ))}
        {pending("responsavel") && <span className={RED}>a definir</span>}
      </Row>
    ),
    item.prepStartsOn && (
      <Row key="preparation" label="Preparação">
        Desde {longDay(item.prepStartsOn, year)}
      </Row>
    ),
    item.registrationUntil && (
      <Row key="registration" label="Inscrições">
        <span>
          Até {longDay(item.registrationUntil, year)}
          {today && <Detail>{closed ? "Encerradas" : `Encerram ${fromToday(today, item.registrationUntil)}`}</Detail>}
        </span>
      </Row>
    ),
    item.origin && (
      <Row key="origin" label="Origem">
        <span className="num">{item.origin}</span>
      </Row>
    ),
    item.linkedActions.length > 0 && (
      <Row key="linked" label={item.linkedActions.length > 1 ? "Ações vinculadas" : "Ação vinculada"}>
        {item.linkedActions.map((title, index) => (
          <span key={index}>{title}</span>
        ))}
      </Row>
    ),
    item.holiday && (
      <Row key="holiday" label="Feriado">
        {saturdays.length === 0
          ? "Na quarta-feira: nenhum sábado fica em cinza"
          : saturdays.map(({ saturday, bridge }) => (
              <span key={saturday}>
                O sábado, {longDay(saturday, year)}, fica em cinza{bridge && " claro"}
              </span>
            ))}
      </Row>
    ),
  ].filter(Boolean);
  return (
    <>
      <div className="grid grid-cols-[0.875rem_minmax(0,1fr)_auto] items-start gap-x-2.5 py-3 pr-2.5 pl-4">
        <span
          aria-hidden
          className={cn("mt-1 size-3.5 rounded-sm", !item.painted && "border border-input")}
          style={{ background: item.painted ? item.fill : undefined }}
        />
        <PopoverTitle
          className={cn(
            "text-base leading-snug font-semibold text-balance wrap-anywhere",
            item.cancelled && "text-muted-foreground line-through",
          )}
        >
          {item.title}
        </PopoverTitle>
        <Button variant="ghost" size="icon" className="-mt-0.5" aria-label="Fechar" onClick={close}>
          <IconX aria-hidden />
        </Button>
        <p className={cn("col-start-2 m-0 mt-0.5 text-sm font-medium", pending("data") && RED)}>
          {dates}
          {pending("data") && ", a definir"}
        </p>
        <p className="col-start-2 m-0 text-muted-foreground">
          {item.organizer}
          {today && !item.cancelled && ` · ${fromToday(today, item.startsOn, last)}`}
        </p>
      </div>
      {rows.length > 0 && (
        <dl className="m-0 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-2 border-t px-4 py-3">{rows}</dl>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
        {actions > 0 && (
          <TrackingButton eventId={item.eventId} returnFocus={returnFocus} onOpen={close} className={buttonVariants()}>
            {actions > 1 ? `Acompanhar ${actions} ações` : "Acompanhar ação"}
          </TrackingButton>
        )}
        <TrackingButton
          eventId={item.eventId}
          comments
          returnFocus={returnFocus}
          onOpen={close}
          className={buttonVariants({ variant: "outline" })}
        >
          {item.comments ? commentsLabel(item.comments) : "Comentar"}
        </TrackingButton>
        {canRestore && (
          <Button variant="outline" disabled={restoring} onClick={() => restore(item.eventId)}>
            Desfazer o cancelamento
          </Button>
        )}
        {onEdit && (
          <Button
            variant="outline"
            aria-haspopup="dialog"
            aria-busy={editPending}
            disabled={editPending}
            onClick={onEdit}
          >
            {editPending ? "Abrindo…" : "Editar"}
          </Button>
        )}
        <Link
          href={`/acoes/eventos?ano=${year}#evento-${item.eventId}`}
          className={buttonVariants({ variant: "link" })}
        >
          Ver em Eventos
        </Link>
        {item.link && !closed && (
          <a href={item.link} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "link" })}>
            {item.registrationUntil ? "Abrir inscrição" : "Abrir link"}{" "}
            <IconExternalLink data-icon="inline-end" aria-hidden />
          </a>
        )}
      </div>
    </>
  );
}

/** Botão que abre o cartão de um evento: junto do ponteiro ou, pelo teclado, do nome do evento. */
export function EventCardButton({
  item,
  year,
  ...props
}: Omit<ComponentProps<"button">, "type" | "onClick" | "aria-label"> & { item: TimelineItem; year: number }) {
  const openCard = useContext(CardContext);
  const pending = pendingLabel(item.pending);
  return (
    <button
      type="button"
      data-event-card
      aria-haspopup="dialog"
      aria-label={[
        item.title,
        eventDatesLabel(item, year),
        item.theme && `tema: ${item.theme}`,
        item.prepLabel && `responsáveis: ${item.prepLabel}`,
        item.registrationLabel && `inscrições até ${dayMonth(item.registrationUntil!)}`,
        pending && `a definir: ${pending}`,
      ]
        .filter(Boolean)
        .join(", ")}
      onClick={(event) => {
        const button = event.currentTarget;
        const name = button.querySelector("[data-event-name]") ?? button;
        // detail 0 = Enter ou espaço; a posição é lida agora: rolar a grade fecha o cartão
        const bar = button.getBoundingClientRect();
        const at =
          event.detail === 0 ? name.getBoundingClientRect() : new DOMRect(event.clientX - 16, bar.top, 32, bar.height);
        openCard(item, button, { getBoundingClientRect: () => at });
      }}
      {...props}
    />
  );
}
