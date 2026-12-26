"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { IconHourglass, IconPlus } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { cn } from "@geas/ui/lib/utils";
import { SectionDot, bookingLook } from "@/components/bookings/booking-look";
import { BookingPopover, slotChanged, type BookingDraft } from "@/components/bookings/booking-popover";
import { todayISO } from "@/lib/associates/model";
import {
  OFFSITE_LABEL,
  SLOT_MINUTES,
  bookingTime,
  gridRange,
  gridSlots,
  longDate,
  slotFree,
  slotSpan,
  toMinutes,
  toTime,
  type BookingEvent,
  type BookingOwner,
  type BookingView,
} from "@/lib/tasks/bookings";
import type { Space } from "@/lib/tasks/model";

/** Outra seção pode reservar com a tela aberta: relê de tempos em tempos e ao voltar para a aba. */
const REFRESH_MS = 30_000;
/** Duração sugerida ao clicar, em horários da grade: 1 hora. */
const DEFAULT_SLOTS = 2;
const ARROWS: Record<string, [column: number, row: number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

/** Largura mínima da coluna: os dez espaços da sede cabem em 1280px sem rolar. */
const COLUMN_REM = 7;
const ROW = "h-9 pointer-coarse:h-11";
/** Abaixo disso não cabe um balão ao lado: ele abre embaixo. */
const NARROW = 640;

type Drag = { column: number; anchor: number; target: number };
/** Onde a reserva nova começou: o balão fica preso aqui, mesmo que o espaço ou o horário mude no formulário. */
type Origin = { column: number; from: number; to: number };

/**
 * Um sábado: colunas = espaços, linhas = horários. Clicar num horário livre (ou arrastar, com o mouse) abre a reserva já
 * preenchida num balão, com a prévia na grade; no teclado, as setas andam pelos horários livres. "Fora da sede" é a faixa de
 * cima, como a dos eventos de dia inteiro numa agenda: não ocupa espaço.
 */
export function BookingsDay({
  picker,
  day,
  spaces,
  bookings,
  events,
  owners,
  canBook,
  manager,
}: {
  /** Seletor de data, no topo do quadro. */
  picker: ReactNode;
  day: string;
  spaces: Space[];
  bookings: BookingView[];
  events: BookingEvent[];
  owners: BookingOwner[];
  canBook: boolean;
  manager: boolean;
}) {
  const router = useRouter();
  const grid = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<BookingDraft | null>(null);
  const [open, setOpen] = useState(false);
  /** Cada abertura é um balão novo: nada digitado no anterior passa para o próximo. */
  const [opening, setOpening] = useState(0);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [side, setSide] = useState<"right" | "bottom">("right");
  const originRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<Element | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [active, setActive] = useState<string | null>(null);

  const offsite = bookings.filter((b) => !b.spaceId);
  const bySpace = spaces.map((space) => bookings.filter((b) => b.spaceId === space.id));
  const range = gridRange(bookings.filter((b) => b.spaceId));
  const slots = gridSlots(range);
  const total = range.end - range.start;
  const free = bySpace.map((list) => slots.map((slot) => slotFree(slot, list)));

  const slotKey = (column: number, row: number) => `${column}-${row}`;
  // um só ponto de parada do Tab: o último horário visitado ou o primeiro livre
  const isFree = (key: string | null) => {
    if (!key) return false;
    const [column, row] = key.split("-").map(Number);
    return free[column]?.[row] ?? false;
  };
  const firstColumn = free.findIndex((column) => column.includes(true));
  const tabStop = isFree(active)
    ? active
    : firstColumn < 0
      ? null
      : slotKey(firstColumn, free[firstColumn].indexOf(true));

  const idle = !draft && !drag;
  useEffect(() => {
    if (!idle) return;
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [idle, router]);

  /** Sem `element`, o balão se prende à marca de origem, que só existe depois de desenhada. */
  const show = (next: BookingDraft, element: Element | null, from: Origin | null = null) => {
    anchor.current = element;
    setOrigin(from);
    setSide(window.innerWidth < NARROW || !next.spaceId ? "bottom" : "right");
    setDraft(next);
    setOpening((count) => count + 1);
    setOpen(true);
  };
  const showBooking = (b: BookingView, element: Element) =>
    show({ booking: b, spaceId: b.spaceId ?? "", startsAt: b.startsAt ?? "", endsAt: b.endsAt ?? "" }, element);
  const reserve = (column: number, from: number, to: number) =>
    show({ booking: null, spaceId: spaces[column].id, startsAt: toTime(from), endsAt: toTime(to) }, null, {
      column,
      from,
      to,
    });
  useLayoutEffect(() => {
    if (origin) anchor.current = originRef.current;
  }, [origin]);

  const selection = drag && slotSpan(drag.anchor, drag.target, bySpace[drag.column]);
  useEffect(() => {
    if (!drag) return;
    // soltar no mesmo horário é um clique, tratado no botão
    const finish = () => {
      setDrag(null);
      if (drag.anchor === drag.target) return;
      const { from, to } = slotSpan(drag.anchor, drag.target, bySpace[drag.column]);
      reserve(drag.column, from, to);
    };
    const cancel = () => setDrag(null);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
    };
  });

  const clickSlot = (column: number, slot: number) => {
    const last = Math.min(slot + (DEFAULT_SLOTS - 1) * SLOT_MINUTES, range.end - SLOT_MINUTES);
    const { from, to } = slotSpan(slot, last, bySpace[column]);
    reserve(column, from, to);
  };

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = ARROWS[event.key];
    const from = (event.target as HTMLElement).dataset.slot;
    if (!step || !from) return;
    event.preventDefault();
    let [column, row] = from.split("-").map(Number);
    do {
      column += step[0];
      row += step[1];
    } while (free[column]?.[row] === false);
    grid.current?.querySelector<HTMLElement>(`[data-slot="${slotKey(column, row)}"]`)?.focus();
  };

  /** Posição de um intervalo na coluna; o que passa da grade é cortado na borda. */
  const place = (from: number, to: number) => {
    const top = Math.max(from, range.start);
    return {
      top: `calc(${((top - range.start) / total) * 100}% + 1px)`,
      // 2px a menos: reservas seguidas não se encostam
      height: `calc(${((Math.min(to, range.end) - top) / total) * 100}% - 2px)`,
    };
  };
  const times = (b: { startsAt: string | null; endsAt: string | null }) => ({
    from: b.startsAt ? toMinutes(b.startsAt) : range.start,
    to: b.endsAt ? toMinutes(b.endsAt) : range.end,
  });
  // a prévia acompanha o arraste e, depois, o que se escolhe no balão
  const preview = drag
    ? { spaceId: spaces[drag.column].id, ...selection! }
    : draft && open && draft.spaceId && slotChanged(draft)
      ? { spaceId: draft.spaceId, ...times(draft) }
      : null;

  const columns = { gridTemplateColumns: `3.5rem repeat(${spaces.length}, minmax(${COLUMN_REM}rem, 1fr))` };
  return (
    <div className="grid gap-2">
      <div className="overflow-hidden surface">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-1 py-1.5">
          {picker}
          {events.length > 0 && (
            <p className="m-0 px-2 text-sm">
              <span className="sr-only">Neste dia: </span>
              {events.map((e) => (e.timeText ? `${e.title} (${e.timeText})` : e.title)).join(" · ")}
            </p>
          )}
        </div>
        <section aria-labelledby="offsite-title" className="flex items-start gap-3 border-b bg-muted px-3 py-2">
          <h3 id="offsite-title" className="m-0 py-1.5 text-xs font-medium text-muted-foreground">
            {OFFSITE_LABEL}
          </h3>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {offsite.map((b) => (
              <BookingBlock key={b.id} booking={b} layout="chip" onOpen={(element) => showBooking(b, element)} />
            ))}
            {canBook ? (
              <Button
                type="button"
                variant="ghost"
                aria-haspopup="dialog"
                onClick={(event) => show({ booking: null, spaceId: "", startsAt: "", endsAt: "" }, event.currentTarget)}
              >
                <IconPlus aria-hidden /> Marcar seção
              </Button>
            ) : (
              offsite.length === 0 && <span className="py-1.5 text-xs text-muted-foreground">Nenhuma seção</span>
            )}
          </div>
        </section>

        <div className="scroll-x-reserved">
          <div
            ref={grid}
            role="group"
            aria-label={`Horários de sábado, ${longDate(day)}`}
            className="text-xs"
            style={{ minWidth: `${3.5 + spaces.length * COLUMN_REM}rem` }}
            onKeyDown={moveFocus}
          >
            <div className="grid" style={columns}>
              {/* a linha que separa os horários é da coluna fixa: acompanha a rolagem lateral */}
              <span className="sticky left-0 z-20 border-r border-b border-r-brand-purple/20 border-b-brand-purple/30 bg-brand-purple-soft" />
              {spaces.map((space, column) => (
                <div
                  key={space.id}
                  className={cn(
                    "flex flex-col justify-end border-b px-2 pt-2.5 pb-2 leading-tight transition-colors",
                    space.needsRequest
                      ? "border-b-caution-line border-l-caution-line/50 bg-caution-soft"
                      : "border-b-brand-purple/30 border-l-brand-purple/20 bg-brand-purple-soft",
                    column > 0 && "border-l",
                    // a coluna em que se está reservando
                    preview?.spaceId === space.id &&
                      "border-b-primary bg-primary text-primary-foreground [&_*]:text-primary-foreground",
                  )}
                >
                  <span className="font-semibold">{space.name}</span>
                  {space.needsRequest && <span className="text-caution">(pedir)</span>}
                </div>
              ))}
            </div>
            <div className="relative grid" style={columns}>
              <div className="sticky left-0 z-20 border-r bg-card">
                {slots.map((slot, row) => (
                  <div key={slot} className={cn("relative pr-2 text-right num text-muted-foreground", ROW)}>
                    {/* o rótulo fica sobre a linha da hora; o primeiro, embaixo dela, para não ser cortado */}
                    {slot % 60 === 0 && (
                      <span className={cn("block leading-none", row === 0 ? "pt-1" : "-translate-y-1/2")}>
                        {toTime(slot)}
                      </span>
                    )}
                    {row === slots.length - 1 && (
                      <span className="absolute right-2 bottom-1 leading-none">{toTime(range.end)}</span>
                    )}
                  </div>
                ))}
              </div>
              {spaces.map((space, column) => (
                <div
                  key={space.id}
                  role="group"
                  aria-label={space.name}
                  className={cn("relative", column > 0 && "border-l", space.needsRequest && "bg-caution-soft/25")}
                >
                  {slots.map((slot, row) => {
                    const key = slotKey(column, row);
                    const line = cn(
                      "block w-full",
                      ROW,
                      row > 0 && "border-t",
                      // meia hora: pontilhada, para a hora cheia guiar o olho
                      slot % 60 !== 0 && "border-dotted",
                    );
                    if (!canBook || !free[column][row]) return <div key={slot} className={line} />;
                    return (
                      <button
                        key={slot}
                        type="button"
                        data-slot={key}
                        tabIndex={key === tabStop ? 0 : -1}
                        aria-haspopup="dialog"
                        aria-label={`Reservar ${space.name} às ${toTime(slot)}`}
                        className={cn(
                          line,
                          "group/slot text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                          !drag && "hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft",
                        )}
                        onFocus={() => setActive(key)}
                        onPointerDown={(event) => {
                          if (event.pointerType === "mouse" && event.button === 0)
                            setDrag({ column, anchor: slot, target: slot });
                        }}
                        onPointerEnter={() =>
                          setDrag((current) => (current?.column === column ? { ...current, target: slot } : current))
                        }
                        onClick={() => clickSlot(column, slot)}
                      >
                        {/* some ao apertar o botão do mouse: sem pointer-events-none, o clique sobre ele se perderia */}
                        {!drag && (
                          <span
                            aria-hidden
                            className="pointer-events-none hidden items-center gap-1 px-2 num font-semibold text-primary group-hover/slot:flex group-focus-visible/slot:flex pointer-coarse:group-hover/slot:hidden"
                          >
                            <IconPlus className="size-3" />
                            {toTime(slot)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {origin?.column === column && (
                    <div
                      ref={originRef}
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0"
                      style={place(origin.from, origin.to)}
                    />
                  )}
                  {bySpace[column].map((b) => {
                    const { from, to } = times(b);
                    return (
                      <BookingBlock
                        key={b.id}
                        booking={b}
                        layout={to - from <= SLOT_MINUTES ? "line" : "block"}
                        style={place(from, to)}
                        onOpen={(element) => showBooking(b, element)}
                      />
                    );
                  })}
                  {preview?.spaceId === space.id && preview.to > range.start && preview.from < range.end && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0.5 overflow-hidden rounded-md bg-primary px-2 py-1 leading-tight font-semibold text-primary-foreground shadow-md"
                      style={place(preview.from, preview.to)}
                    >
                      <span className="num">
                        {toTime(preview.from)}–{toTime(preview.to)}
                      </span>
                    </div>
                  )}
                </div>
              ))}
              <NowLine day={day} range={range} />
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-1 text-xs text-muted-foreground">
        {canBook && <span>Clique ou arraste num horário livre para reservar.</span>}
        {spaces.some((space) => space.needsRequest) && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-3 w-4 rounded-[3px] border border-caution-line bg-caution-soft" />
            Espaço da Comunidade
          </span>
        )}
        {bookings.some((b) => b.status === "pedido") && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-3 w-4 rounded-[3px] border border-dashed border-foreground/60 bg-card" />
            Aguardando confirmação
          </span>
        )}
      </div>

      <BookingPopover
        key={opening}
        open={open}
        draft={draft}
        onDraftChange={setDraft}
        onClose={() => setOpen(false)}
        onClosed={() => {
          setDraft(null);
          setOrigin(null);
        }}
        anchor={anchor}
        side={side}
        day={day}
        spaces={spaces}
        owners={owners}
        manager={manager}
      />
    </div>
  );
}

const CLOCK = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const everyMinute = (notify: () => void) => {
  const timer = setInterval(notify, 20_000);
  return () => clearInterval(timer);
};

/** A hora de agora, no próprio sábado. Só no navegador: a página do servidor pode ter sido gerada minutos antes. */
function NowLine({ day, range }: { day: string; range: { start: number; end: number } }) {
  const now = useSyncExternalStore(
    everyMinute,
    () => (todayISO() === day ? CLOCK.format(new Date()) : ""),
    () => "",
  );
  if (!now) return null;
  const minutes = toMinutes(now);
  if (minutes < range.start || minutes > range.end) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute right-0 left-14 z-10 h-0.5 bg-brand-orange before:absolute before:-top-1 before:left-0 before:size-2.5 before:rounded-full before:bg-brand-orange"
      style={{ top: `${((minutes - range.start) / (range.end - range.start)) * 100}%` }}
    />
  );
}

/** Uma reserva: `block` e `line` (meia hora ou menos, uma linha só) na grade; `chip` na faixa "Fora da sede". */
function BookingBlock({
  booking,
  layout,
  style,
  onOpen,
}: {
  booking: BookingView;
  layout: "block" | "line" | "chip";
  style?: { top: string; height: string };
  onOpen: (element: Element) => void;
}) {
  const pending = booking.status === "pedido";
  // até 1 hora, a quarta linha não cabe inteira: a observação fica nos detalhes
  const tight =
    pending && !!booking.startsAt && !!booking.endsAt && toMinutes(booking.endsAt) - toMinutes(booking.startsAt) <= 60;
  const text = `${booking.who}, ${booking.space}, ${bookingTime(booking)}${pending ? " (aguardando confirmação)" : ""}${booking.notes ? `: ${booking.notes}` : ""}`;
  const who = (
    <span className={cn("flex min-w-0 items-center gap-1.5", layout === "block" && "shrink-0")}>
      <SectionDot fill={booking.fill} className="size-2" />
      <span className="truncate font-semibold">{booking.who}</span>
      {pending && layout === "line" && <IconHourglass aria-hidden className="size-3 shrink-0 text-caution" />}
    </span>
  );
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`Abrir reserva: ${text}`}
      title={text}
      onClick={(event) => onOpen(event.currentTarget)}
      style={{ ...style, ...bookingLook(booking.fill, pending) }}
      className={cn(
        "overflow-hidden rounded-md border text-left text-xs leading-tight text-foreground transition-[filter] hover:brightness-97 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        pending && "border-dashed",
        layout === "block" && "absolute inset-x-0.5 flex flex-col gap-0.5 px-2 py-1",
        layout === "line" && "absolute inset-x-0.5 flex items-center px-2",
        layout === "chip" && "flex h-7 max-w-full items-center gap-1.5 px-2 pointer-coarse:h-9",
      )}
    >
      {who}
      {layout === "block" && (
        <>
          <span className="shrink-0 truncate num">{bookingTime(booking)}</span>
          {pending && (
            <span className="flex shrink-0 items-center gap-1 font-medium text-caution">
              <IconHourglass aria-hidden className="size-3 shrink-0" /> Aguardando
            </span>
          )}
          {booking.notes && !tight && <span className="shrink-0 truncate text-foreground/80">{booking.notes}</span>}
        </>
      )}
      {layout === "chip" && (
        <span className="truncate text-foreground/80">
          {[booking.startsAt && bookingTime(booking), booking.notes].filter(Boolean).join(" · ")}
        </span>
      )}
    </button>
  );
}
