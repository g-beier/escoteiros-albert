"use client";

import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { Label } from "@geas/ui/components/label";
import { Textarea } from "@geas/ui/components/textarea";
import { cn } from "@geas/ui/lib/utils";
import { upperCaseName } from "@geas/ui/lib/text";
import { saveComment } from "@/app/(acoes)/acoes/actions";
import {
  COMMENT_MAX,
  commentBody,
  mentionOptions,
  mentionQuery,
  type CommentPerson,
  type CommentTarget,
} from "@/lib/tasks/comments";

/** Rascunhos por campo: fechar a janela, ou o formulário, não perde o que foi escrito. */
const drafts = new Map<string, string>();

/** Campo de comentário, de resposta ou de edição, com sugestões de nomes depois do @. */
export function CommentForm({
  target,
  people,
  parentId,
  edit,
  label,
  submit,
  autoFocus = false,
  onSaved,
  onCancel,
}: {
  target: CommentTarget;
  people: CommentPerson[];
  parentId?: string;
  /** O próprio comentário, para mudar: o texto já com os nomes. */
  edit?: { id: string; text: string };
  label: string;
  submit: string;
  autoFocus?: boolean;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const key = edit?.id ?? parentId ?? ("taskId" in target ? target.taskId : target.eventId);
  const draftKey = `${edit ? "editar" : "novo"}:${key}`;
  const [text, setText] = useState(() => drafts.get(draftKey) ?? edit?.text ?? "");
  const [mention, setMention] = useState<{ query: string; from: number } | null>(null);
  const [active, setActive] = useState(0);
  const [saving, start] = useTransition();
  const field = useRef<HTMLTextAreaElement>(null);
  const options = mention ? mentionOptions(mention.query, people) : [];
  const chosen = Math.min(active, options.length - 1);

  const change = (value: string) => {
    setText(value);
    if (value.trim() && value !== edit?.text) drafts.set(draftKey, value);
    else drafts.delete(draftKey);
  };
  const follow = (element: HTMLTextAreaElement) => {
    const next =
      element.selectionStart === element.selectionEnd ? mentionQuery(element.value, element.selectionStart) : null;
    setMention(next);
    if (next?.query !== mention?.query) setActive(0);
  };
  const pick = (person: CommentPerson) => {
    if (!mention) return;
    const before = `${text.slice(0, mention.from)}@${person.label} `;
    const after = text.slice(mention.from + 1 + mention.query.length).replace(/^ /, "");
    change(before + after);
    setMention(null);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(before.length, before.length);
    });
  };
  const save = () =>
    start(async () => {
      const result = await saveComment({ target, parentId, id: edit?.id, body: commentBody(text, people) });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      drafts.delete(draftKey);
      setText("");
      onSaved();
    });

  return (
    <ActionForm action={() => !saving && save()} className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        ref={field}
        id={id}
        name="body"
        required
        autoFocus={autoFocus}
        maxLength={COMMENT_MAX}
        value={text}
        placeholder={parentId || edit ? undefined : "Use @ para mencionar alguém"}
        className="md:text-sm"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={options.length > 0}
        aria-controls={options.length ? `${id}-nomes` : undefined}
        aria-activedescendant={options.length ? `${id}-${chosen}` : undefined}
        onChange={(event) => {
          change(event.target.value);
          follow(event.target);
        }}
        onSelect={(event) => follow(event.currentTarget)}
        onBlur={() => setMention(null)}
        onKeyDown={(event) => {
          if (!options.length || event.ctrlKey || event.metaKey) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setActive((chosen + (event.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
          } else if (event.key === "Enter" || event.key === "Tab") {
            event.preventDefault();
            pick(options[chosen]!);
          } else if (event.key === "Escape") {
            // fecha só a lista, não a janela em volta
            event.preventDefault();
            event.stopPropagation();
            setMention(null);
          }
        }}
      />
      {options.length > 0 && (
        <ul id={`${id}-nomes`} role="listbox" aria-label="Pessoas" className="m-0 list-none surface p-1">
          {options.map((person, index) => (
            <li
              key={person.id}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === chosen}
              className={cn(
                "flex cursor-pointer flex-wrap items-baseline gap-x-2 rounded-sm px-2 py-1.5 text-sm pointer-coarse:min-h-11 pointer-coarse:items-center",
                index === chosen && "bg-muted",
              )}
              // antes do blur: o campo não perde o foco
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => pick(person)}
            >
              <span className="font-medium">{person.label}</span>
              <span className="text-xs text-muted-foreground">{upperCaseName(person.name)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-start gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? "Enviando…" : submit}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={onCancel}>
            Cancelar
          </Button>
        )}
      </div>
    </ActionForm>
  );
}
