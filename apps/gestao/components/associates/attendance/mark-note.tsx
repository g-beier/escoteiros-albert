"use client";

import { useId, useRef, useState, useTransition, type RefObject } from "react";
import { IconMessage } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Label } from "@geas/ui/components/label";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@geas/ui/components/popover";
import { Textarea } from "@geas/ui/components/textarea";
import { MarkButtons } from "./mark-buttons";
import { ADULT_KEYS, longDay, MARK_TEXT, type AdultMark } from "@/lib/associates/attendance";

/**
 * Marca com observação, num popover, igual na previsão e na frequência dos adultos: a tecla da marca escolhe, Tab vai
 * à observação, Enter (ou Ctrl/⌘+Enter no texto) salva. A observação acompanha uma marca: sem marca não há onde guardar.
 */
export function MarkNote<M extends AdultMark>({
  session,
  personName,
  question,
  marks,
  titles,
  current,
  notice,
  submitLabel = "Salvar",
  placeholder,
  onSave,
  onSaved,
  triggerId,
  returnFocus,
  className,
}: {
  session: { day: string | null; label: string | null };
  personName: string;
  question: string;
  marks: readonly M[];
  titles?: Partial<Record<M, string>>;
  current: { mark: M | null; note?: string | null };
  /** Aviso acima da pergunta (ex.: a data mudou). */
  notice?: React.ReactNode;
  submitLabel?: string;
  placeholder: string;
  onSave: (mark: M, note: string) => Promise<{ error?: string }>;
  onSaved?: () => void;
  triggerId?: string;
  returnFocus?: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mark, setMark] = useState<M | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const field = useId();
  const form = useRef<HTMLFormElement>(null);
  const markButton = (value: M) => form.current?.querySelector<HTMLElement>(`[data-answer="${value}"]`) ?? null;
  const name = session.label ?? "Atividade";
  const action = current.note ? "Editar observação" : "Observação";

  function changeOpen(next: boolean) {
    if (next) {
      setMark(current.mark);
      setNote(current.note ?? "");
      setError("");
    }
    setOpen(next);
  }

  function choose(value: M) {
    setMark(value);
    setError("");
    markButton(value)?.focus();
  }

  function save() {
    if (pending) return;
    if (!mark) {
      setError(
        `Escolha ${new Intl.ListFormat("pt-BR", { type: "disjunction" }).format(marks.map((m) => MARK_TEXT[m]))}.`,
      );
      markButton(marks[0])?.focus();
      return;
    }
    setError("");
    startTransition(async () => {
      const result = await onSave(mark, note);
      if (result.error) setError(result.error);
      else {
        setOpen(false);
        onSaved?.();
      }
    });
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        id={triggerId}
        render={<Button variant="outline" className={className} />}
        aria-label={`${action} · ${personName} · ${name}`}
      >
        <IconMessage data-icon="inline-start" aria-hidden />
        {action}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-[var(--available-height)] max-w-[calc(100vw-1rem)] overflow-y-auto"
        initialFocus={() => markButton(current.mark ?? marks[0])}
        finalFocus={returnFocus}
      >
        <form
          ref={form}
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
          onKeyDown={(event) => {
            const target = event.target;
            const typing = target instanceof HTMLTextAreaElement;
            const modifier = event.ctrlKey || event.metaKey;
            const key = ADULT_KEYS[event.key.toLowerCase()];
            const chosen = marks.find((value) => value === key);
            if (!typing && !modifier && !event.altKey && chosen) {
              event.preventDefault();
              if (!pending) choose(chosen);
              return;
            }
            // Enter salva também com o foco numa marca (Espaço alterna); Salvar e Cancelar seguem como botões
            const onMark = target instanceof HTMLElement && !!target.closest("[data-answer]");
            if (event.key !== "Enter" || !(onMark || (typing && modifier))) return;
            // aqui, e não no atalho global: evita enviar duas vezes
            event.preventDefault();
            event.stopPropagation();
            save();
          }}
        >
          <PopoverHeader>
            <PopoverTitle>{name}</PopoverTitle>
            <PopoverDescription>
              {personName}
              {session.day ? ` · ${longDay(session.day)}` : ""}
            </PopoverDescription>
          </PopoverHeader>
          {notice}
          <div className="grid gap-1.5">
            <p className="m-0 font-medium">{question}</p>
            <MarkButtons
              label={`${personName}: ${question}`}
              marks={marks}
              titles={titles}
              mark={mark}
              // aqui nada é gravado antes de salvar: clicar de novo na escolhida não a desmarca
              onMark={(value) => value && choose(value)}
              disabled={pending}
              className="w-full"
              itemClassName="flex-1 pointer-coarse:h-11"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={field}>Observação</Label>
            <Textarea
              id={field}
              className="min-h-20"
              value={note}
              maxLength={500}
              placeholder={placeholder}
              onChange={(event) => setNote(event.target.value)}
              disabled={pending}
            />
          </div>
          {error && (
            <p role="alert" className="m-0 text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-row-reverse items-center gap-2">
            <Button type="submit" className="pointer-coarse:h-11" disabled={pending}>
              {pending ? "Salvando…" : submitLabel}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="pointer-coarse:h-11"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <span className="mr-auto text-[11px] text-muted-foreground pointer-coarse:hidden">Ctrl/⌘+Enter salva</span>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
