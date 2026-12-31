"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { cn } from "@geas/ui/lib/utils";
import { deleteComment, loadConversation } from "@/app/(acoes)/acoes/actions";
import { announceNoticesRead, onOpenComment } from "@/components/tasks/comment-events";
import { CommentForm } from "@/components/tasks/comment-form";
import type { Conversation as Loaded } from "@/lib/server/tasks/comments";
import {
  commentParts,
  commentText,
  commentThreads,
  NO_AUTHOR,
  type CommentTarget,
  type CommentView,
} from "@/lib/tasks/comments";

const WHEN = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

type Open = { kind: "responder" | "editar"; id: string } | null;

/**
 * Conversa de uma ação ou de um evento (a ação que acompanha um evento mostra a do evento): por data, com respostas em um
 * nível. Pede os comentários ao aparecer, para a página não esperar por eles, e abrir já os marca como lidos.
 */
export function Conversation({
  target,
  title = "Comentários",
  focus = false,
}: {
  target: CommentTarget;
  title?: string;
  /** Aberta pelos comentários ("Comentários…", a marca): a janela já rola até aqui. */
  focus?: boolean;
}) {
  const key = "taskId" in target ? target.taskId : target.eventId;
  const byTask = "taskId" in target;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const section = useRef<HTMLElement>(null);

  const load = useCallback(() => loadConversation(byTask ? { taskId: key } : { eventId: key }), [byTask, key]);
  const show = (result: Awaited<ReturnType<typeof load>>, scroll: boolean) => {
    setError(result.error ?? null);
    if (!result.conversation) return;
    setLoaded(result.conversation);
    // sempre, não só com aviso não lido: o sininho pode ter contado um instante antes de a conversa os marcar
    announceNoticesRead();
    if (!scroll) return;
    const cited = /^#comentario-([0-9a-f-]{36})$/.exec(window.location.hash)?.[1];
    const found = cited && result.conversation.comments.some(({ id }) => id === cited) ? cited : null;
    setHighlighted(found);
    requestAnimationFrame(() => {
      const element = found ? document.getElementById(`comentario-${found}`) : focus ? section.current : null;
      element?.scrollIntoView({ block: found ? "center" : "start" });
    });
  };
  const onLoaded = useEffectEvent(show);
  useEffect(() => {
    let current = true;
    const read = () => load().then((result) => current && onLoaded(result, true));
    void read();
    const stop = onOpenComment(() => void read());
    return () => {
      current = false;
      stop();
    };
  }, [load]);
  const reload = () => {
    setOpen(null);
    void load().then((result) => show(result, false));
  };
  const remove = async (comment: CommentView) => {
    const confirmed = await confirmAction({
      title: comment.mine ? "Apagar o seu comentário?" : `Apagar o comentário de ${comment.author ?? NO_AUTHOR}?`,
      description: "O texto é apagado de vez. As respostas continuam.",
      confirmLabel: "Apagar comentário",
      destructive: true,
    });
    if (!confirmed) return;
    const result = await deleteComment(comment.id);
    if (result.error) toast.error(result.error);
    reload();
  };

  const threads = loaded ? commentThreads(loaded.comments) : [];
  const view = (comment: CommentView, rootId: string) =>
    loaded && open?.kind === "editar" && open.id === comment.id && comment.body ? (
      <CommentForm
        target={target}
        people={loaded.people}
        edit={{ id: comment.id, text: commentText(comment.body, loaded.people) }}
        label="Editar comentário"
        submit="Salvar"
        autoFocus
        onSaved={reload}
        onCancel={() => setOpen(null)}
      />
    ) : (
      <Comment comment={comment} people={loaded!.people} highlighted={comment.id === highlighted}>
        {loaded!.canWrite && (
          <>
            {threads.some(({ root }) => root.id === rootId && root.body !== null) && (
              <CommentAction onClick={() => setOpen({ kind: "responder", id: rootId })}>Responder</CommentAction>
            )}
            {comment.mine && (
              <CommentAction onClick={() => setOpen({ kind: "editar", id: comment.id })}>Editar</CommentAction>
            )}
            {comment.canDelete && <CommentAction onClick={() => remove(comment)}>Apagar</CommentAction>}
          </>
        )}
      </Comment>
    );

  return (
    <section ref={section} id="comentarios" aria-label={title} className="scroll-mt-24 text-sm">
      <h3 className="m-0 mb-2 text-sm font-semibold">{title}</h3>
      <div className="divide-y overflow-hidden surface">
        {error && !loaded ? (
          <p className="m-0 flex flex-wrap items-center gap-2 p-3 text-muted-foreground">
            {error}
            <Button size="sm" variant="outline" onClick={reload}>
              Tentar de novo
            </Button>
          </p>
        ) : !loaded ? (
          <p className="m-0 p-3 text-muted-foreground">Carregando os comentários…</p>
        ) : (
          <>
            {threads.map(({ root, replies }) => (
              <article
                key={root.id}
                className="grid gap-3 p-3"
                aria-label={`Comentário de ${root.author ?? NO_AUTHOR}`}
              >
                {view(root, root.id)}
                {(replies.length > 0 || (open?.kind === "responder" && open.id === root.id)) && (
                  <div className="ml-2 grid gap-3 border-l-2 pl-3 sm:ml-4">
                    {replies.map((reply) => (
                      <div key={reply.id}>{view(reply, root.id)}</div>
                    ))}
                    {open?.kind === "responder" && open.id === root.id && (
                      <CommentForm
                        target={target}
                        people={loaded.people}
                        parentId={root.id}
                        label="Resposta"
                        submit="Responder"
                        autoFocus
                        onSaved={reload}
                        onCancel={() => setOpen(null)}
                      />
                    )}
                  </div>
                )}
              </article>
            ))}
            {loaded.canWrite ? (
              <div className="p-3">
                <CommentForm
                  key={key}
                  target={target}
                  people={loaded.people}
                  label="Novo comentário"
                  submit="Comentar"
                  onSaved={reload}
                />
              </div>
            ) : (
              <p className="m-0 p-3 text-muted-foreground">
                {threads.length ? "O ano está encerrado: a conversa é só para leitura." : "Nenhum comentário."}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

const CommentAction = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    className="touch-target cursor-pointer text-xs font-medium text-primary hover:underline"
    onClick={onClick}
  >
    {children}
  </button>
);

function Comment({
  comment,
  people,
  highlighted,
  children,
}: {
  comment: CommentView;
  people: Loaded["people"];
  highlighted: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={`comentario-${comment.id}`}
      className={cn("grid gap-1 rounded-sm", highlighted && "bg-primary/10 ring-8 ring-primary/10")}
    >
      {comment.body === null ? (
        <p className="m-0 text-muted-foreground italic">Comentário apagado</p>
      ) : (
        <>
          <p className="m-0 flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
            <span className="text-sm font-semibold text-foreground">
              {comment.author ?? (comment.mine ? "Você" : NO_AUTHOR)}
            </span>
            <time dateTime={comment.createdAt} className="num">
              {WHEN.format(new Date(comment.createdAt))}
            </time>
            {comment.editedAt && <span title={WHEN.format(new Date(comment.editedAt))}>editado</span>}
            {comment.unread && <span className="font-semibold text-primary">novo</span>}
          </p>
          <p className="m-0 wrap-anywhere whitespace-pre-line" data-copy>
            {commentParts(comment.body, people).map((part, index) =>
              part.mention ? (
                <span key={index} className="font-semibold text-primary">
                  {part.text}
                </span>
              ) : (
                part.text
              ),
            )}
          </p>
        </>
      )}
      <div className="flex flex-wrap gap-x-4">{children}</div>
    </div>
  );
}
