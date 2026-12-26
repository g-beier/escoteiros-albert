"use client";

import { useActionState, useRef, useState, useTransition, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  IconAlignLeft,
  IconClock,
  IconExternalLink,
  IconHourglass,
  IconMapPin,
  IconPencil,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { ActionForm, useFieldError } from "@geas/ui/components/action-form";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { Popover, PopoverContent, PopoverTitle } from "@geas/ui/components/popover";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { deleteBooking, saveBooking, setBookingStatus } from "@/app/(gestao)/espacos/actions";
import { SectionDot } from "@/components/bookings/booking-look";
import { Field } from "@/components/tasks/fields";
import {
  OFFSITE_LABEL,
  bookingTime,
  dayMonth,
  longDate,
  ownerValue,
  shiftEnd,
  timeOptions,
  type BookingOwner,
  type BookingView,
} from "@/lib/tasks/bookings";
import type { Space } from "@/lib/tasks/model";

/** O que está sendo reservado; a grade desenha a prévia por aqui. `spaceId` vazio = fora da sede; sem horário = dia todo. */
export type BookingDraft = {
  booking: BookingView | null;
  spaceId: string;
  startsAt: string;
  endsAt: string;
};

/** Reserva nova, ou existente com outro espaço ou horário. */
export const slotChanged = ({ booking, spaceId, startsAt, endsAt }: BookingDraft) =>
  !booking ||
  spaceId !== (booking.spaceId ?? "") ||
  startsAt !== (booking.startsAt ?? "") ||
  endsAt !== (booking.endsAt ?? "");

/** Horário sugerido ao desmarcar "O dia todo". */
const DEFAULT_TIMES = { startsAt: "14:00", endsAt: "17:00" };

const fieldsOf = (day: string, owner: string, draft: BookingDraft, notes: string) => ({
  bookingId: draft.booking?.id ?? "",
  bookedOn: day,
  spaceId: draft.spaceId,
  startsAt: draft.startsAt,
  endsAt: draft.endsAt,
  eventId: draft.booking?.eventId ?? "",
  sectionId: owner.startsWith("s:") ? owner.slice(2) : "",
  areaId: owner.startsWith("r:") ? owner.slice(2) : "",
  notes,
});
const formData = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

/**
 * Reserva num balão ao lado do que foi clicado: uma nova abre direto no formulário; uma existente, nos detalhes, com
 * editar e cancelar para quem pode.
 */
export function BookingPopover({
  open,
  draft,
  onDraftChange,
  onClose,
  onClosed,
  anchor,
  side,
  day,
  spaces,
  owners,
  manager,
}: {
  open: boolean;
  draft: BookingDraft | null;
  onDraftChange: (draft: BookingDraft) => void;
  onClose: () => void;
  /** Depois da animação de saída. */
  onClosed: () => void;
  anchor: RefObject<Element | null>;
  side: "right" | "bottom";
  day: string;
  spaces: Space[];
  owners: BookingOwner[];
  manager: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const submit = useRef<HTMLButtonElement>(null);
  const close = () => {
    setEditing(false);
    onClose();
  };
  const form = draft && (!draft.booking || editing);
  return (
    <Popover
      open={open}
      onOpenChange={(value) => !value && close()}
      onOpenChangeComplete={(value) => !value && onClosed()}
    >
      <PopoverContent
        anchor={anchor}
        side={side}
        align="start"
        sideOffset={8}
        collisionPadding={12}
        // Enter reserva logo depois do clique; nos detalhes, o primeiro botão
        initialFocus={() => submit.current ?? true}
        className="max-h-(--available-height) w-[min(22rem,calc(100vw-1.5rem))] gap-3 overflow-y-auto rounded-xl p-4"
      >
        {draft &&
          (form ? (
            <BookingForm
              draft={draft}
              onDraftChange={onDraftChange}
              onDone={close}
              submit={submit}
              day={day}
              spaces={spaces}
              owners={owners}
            />
          ) : (
            <BookingDetails
              booking={draft.booking!}
              space={spaces.find((s) => s.id === draft.booking?.spaceId)}
              day={day}
              manager={manager}
              onEdit={() => setEditing(true)}
              onDone={close}
            />
          ))}
      </PopoverContent>
    </Popover>
  );
}

function BookingForm({
  draft,
  onDraftChange,
  onDone,
  submit,
  day,
  spaces,
  owners,
}: {
  draft: BookingDraft;
  onDraftChange: (draft: BookingDraft) => void;
  onDone: () => void;
  submit: RefObject<HTMLButtonElement | null>;
  day: string;
  spaces: Space[];
  owners: BookingOwner[];
}) {
  const { booking, spaceId, startsAt, endsAt } = draft;
  const router = useRouter();
  const [owner, setOwner] = useState(booking ? ownerValue(booking) : (owners[0]?.value ?? ""));
  const [notes, setNotes] = useState(booking?.notes ?? "");
  // na Comunidade, horário novo depende de um pedido; a declaração vale só para o espaço e o horário em que foi marcada
  const space = spaces.find((s) => s.id === spaceId);
  const requested = space?.needsRequest && slotChanged(draft) ? space : null;
  const slot = `${spaceId} ${startsAt} ${endsAt}`;
  const [sentFor, setSentFor] = useState("");
  const [state, action, pending] = useActionState(async (previous: ActionResult, data: FormData) => {
    const result = await saveBooking(previous, data);
    // recusada (outra seção reservou antes): relê para a grade mostrar quem ficou com o horário
    if (result.error) router.refresh();
    else {
      if (result.success) toast.success(result.success);
      onDone();
    }
    return result;
  }, {});
  // uma reserva antiga pode ser de quem não está mais na lista (seção encerrada, outra área)
  const options =
    booking && !owners.some((o) => o.value === ownerValue(booking))
      ? [...owners, { value: ownerValue(booking), label: booking.who }]
      : owners;
  return (
    <ActionForm action={action} result={state} className="grid gap-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <PopoverTitle className="m-0 text-base font-semibold">
            {booking ? "Editar reserva" : spaceId ? "Nova reserva" : OFFSITE_LABEL}
          </PopoverTitle>
          <p className="m-0 text-xs text-muted-foreground">Sábado, {longDate(day)}</p>
        </div>
        <CloseButton onClick={onDone} />
      </div>
      {Object.entries(fieldsOf(day, owner, draft, notes)).map(
        ([name, value]) => name !== "notes" && <input key={name} type="hidden" name={name} value={value} />,
      )}
      <Field id="booking-owner" name="sectionId" label="Para">
        <OptionSelect id="booking-owner" value={owner} onValueChange={setOwner} options={options} />
      </Field>
      <Field id="booking-space" name="spaceId" label="Espaço">
        <OptionSelect
          id="booking-space"
          value={spaceId}
          onValueChange={(value) => onDraftChange({ ...draft, spaceId: value })}
          options={spaces.map((s) => ({ value: s.id, label: s.name }))}
          emptyLabel={OFFSITE_LABEL}
        />
      </Field>
      <div className="grid gap-2">
        {startsAt && (
          <div className="grid grid-cols-2 items-start gap-3">
            <Field id="booking-start" name="startsAt" label="Início">
              <OptionSelect
                id="booking-start"
                value={startsAt}
                onValueChange={(value) =>
                  onDraftChange({ ...draft, startsAt: value, endsAt: shiftEnd(startsAt, endsAt, value) })
                }
                options={timeOptions(startsAt)}
                className="num"
              />
            </Field>
            <Field id="booking-end" name="endsAt" label="Fim">
              <OptionSelect
                id="booking-end"
                value={endsAt}
                onValueChange={(value) => onDraftChange({ ...draft, endsAt: value })}
                options={timeOptions(endsAt, startsAt)}
                className="num"
              />
            </Field>
          </div>
        )}
        <label className="flex w-fit cursor-pointer items-center gap-2 text-xs">
          <Checkbox
            checked={!startsAt}
            onCheckedChange={(allDay) =>
              onDraftChange({ ...draft, ...(allDay ? { startsAt: "", endsAt: "" } : DEFAULT_TIMES) })
            }
          />
          O dia todo
        </label>
      </div>
      <Field id="booking-notes" name="notes" label={spaceId ? "Observação" : "Onde vai ser"}>
        <Input
          id="booking-notes"
          name="notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          maxLength={300}
        />
      </Field>
      {requested && (
        <RequestConfirm
          space={requested}
          when={`${dayMonth(day)}, ${startsAt ? `${startsAt}–${endsAt}` : "o dia todo"}`}
          checked={sentFor === slot}
          onChange={(sent) => setSentFor(sent ? slot : "")}
        />
      )}
      {state.error && !state.field && !pending && (
        <p role="alert" className="m-0 text-xs font-medium text-destructive">
          {state.error}
        </p>
      )}
      {/* sempre à vista, mesmo quando o balão rola numa tela baixa */}
      <div className="sticky -bottom-4 -mx-4 -mb-4 flex justify-end rounded-b-xl bg-popover px-4 pt-2 pb-4">
        <Button ref={submit} type="submit" size="lg" className="px-4" disabled={pending}>
          {pending ? "Salvando…" : booking ? "Salvar" : spaceId ? "Reservar" : "Marcar"}
        </Button>
      </div>
    </ActionForm>
  );
}

/** Link do formulário do pedido à Comunidade; sem ele cadastrado, nada. */
const RequestLink = ({ url }: { url: string | null | undefined }) =>
  url ? (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonVariants({ variant: "outline", size: "lg" })}
    >
      Abrir formulário do pedido <IconExternalLink aria-hidden />
    </a>
  ) : null;

/** Espaço da Comunidade: o link do pedido e a declaração, obrigatória, de que ele já foi feito para este horário. */
function RequestConfirm({
  space,
  when,
  checked,
  onChange,
}: {
  space: Space;
  when: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { error, clear } = useFieldError("requestSent");
  return (
    <div
      data-field="requestSent"
      data-field-managed
      className="grid gap-2.5 rounded-lg border border-caution-line bg-caution-soft p-3 text-xs"
    >
      <p className="m-0">Este espaço é da Comunidade. Faça o pedido antes de reservar.</p>
      <div className="empty:hidden">
        <RequestLink url={space.requestUrl} />
      </div>
      <label className="flex cursor-pointer items-start gap-2 font-medium">
        <Checkbox
          className="mt-px bg-card"
          checked={checked}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? "request-sent-error" : undefined}
          onCheckedChange={(value) => {
            clear();
            onChange(value === true);
          }}
        />
        <span>
          {space.requestUrl ? "Já preenchi o formulário" : "Já fiz o pedido"}: {space.name}, {when}
        </span>
      </label>
      {error && (
        <p id="request-sent-error" role="alert" className="m-0 font-medium text-destructive">
          {error}
        </p>
      )}
      <input type="hidden" name="requestSent" value={checked ? "on" : ""} />
    </div>
  );
}

function BookingDetails({
  booking,
  space,
  day,
  manager,
  onEdit,
  onDone,
}: {
  booking: BookingView;
  space: Space | undefined;
  day: string;
  manager: boolean;
  onEdit: () => void;
  onDone: () => void;
}) {
  const [busy, start] = useTransition();
  const pending = booking.status === "pedido";

  const restore = async () => {
    const draft = {
      booking: null,
      spaceId: booking.spaceId ?? "",
      startsAt: booking.startsAt ?? "",
      endsAt: booking.endsAt ?? "",
    };
    const fields = {
      ...fieldsOf(day, ownerValue(booking), draft, booking.notes ?? ""),
      eventId: booking.eventId ?? "",
    };
    const result = await saveBooking({}, formData({ ...fields, requestSent: "on" }));
    if (result.error) toast.error(result.error);
    else if (result.success) toast.success(result.success);
  };
  const cancel = () =>
    start(async () => {
      const result = await deleteBooking({}, formData({ bookingId: booking.id }));
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Reserva cancelada.", { action: { label: "Desfazer", onClick: () => void restore() } });
      onDone();
    });
  const confirm = () =>
    start(async () => {
      const result = await setBookingStatus({}, formData({ bookingId: booking.id, status: "confirmado" }));
      if (result.error) toast.error(result.error);
      else {
        toast.success("Reserva confirmada.", { action: { label: "Desfazer", onClick: () => void unconfirm() } });
        onDone();
      }
    });
  const unconfirm = async () => {
    const result = await setBookingStatus({}, formData({ bookingId: booking.id, status: "pedido" }));
    if (result.error) toast.error(result.error);
    else if (result.success) toast.success(result.success);
  };

  return (
    <>
      <div className="-mt-1.5 -mr-1.5 flex justify-end gap-1">
        {booking.canEdit && (
          <>
            <Button variant="ghost" size="icon-lg" aria-label="Editar reserva" disabled={busy} onClick={onEdit}>
              <IconPencil aria-hidden />
            </Button>
            <Button variant="ghost" size="icon-lg" aria-label="Cancelar reserva" disabled={busy} onClick={cancel}>
              <IconTrash aria-hidden />
            </Button>
          </>
        )}
        <CloseButton onClick={onDone} />
      </div>
      <div className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 gap-y-3 text-sm [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:text-muted-foreground">
        <SectionDot fill={booking.fill} className="mt-1.5 size-3.5 justify-self-center" />
        <div>
          <PopoverTitle className="m-0 text-lg leading-snug font-semibold">{booking.who}</PopoverTitle>
          <p className="m-0 text-muted-foreground">Sábado, {longDate(day)}</p>
        </div>
        <IconClock aria-hidden />
        <p className="m-0 num first-letter:uppercase">{bookingTime(booking)}</p>
        <IconMapPin aria-hidden />
        <p className="m-0">{booking.space}</p>
        {booking.notes && (
          <>
            <IconAlignLeft aria-hidden />
            <p className="m-0 break-words" data-copy>
              {booking.notes}
            </p>
          </>
        )}
        {pending && (
          <>
            <IconHourglass aria-hidden />
            <div>
              <p className="m-0 font-semibold">Aguardando confirmação</p>
              <p className="m-0 text-muted-foreground">Falta a resposta da Comunidade.</p>
            </div>
          </>
        )}
      </div>
      {pending && booking.canEdit && (
        <div className="flex flex-wrap justify-end gap-2">
          <RequestLink url={space?.requestUrl} />
          {manager && (
            <Button size="lg" className="px-4" disabled={busy} onClick={confirm}>
              Confirmar reserva
            </Button>
          )}
        </div>
      )}
    </>
  );
}

const CloseButton = ({ onClick }: { onClick: () => void }) => (
  <Button type="button" variant="ghost" size="icon-lg" aria-label="Fechar" onClick={onClick}>
    <IconX aria-hidden />
  </Button>
);
