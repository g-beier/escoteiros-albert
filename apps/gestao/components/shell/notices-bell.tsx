"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { IconBell } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { HeaderPanel } from "@geas/ui/components/header-panel";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { readAllNotices } from "@/app/(acoes)/acoes/actions";
import { announceOpenComment, onNoticesRead } from "@/components/tasks/comment-events";
import { noticeText, type Notice } from "@/lib/tasks/comments";

type Answer = { unread: number; items?: Notice[] };

const WHEN = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

/** Cada tela monta o próprio cabeçalho: a contagem de há pouco vale até a nova chegar, e não se pede a cada clique. */
let last = { unread: 0, at: 0 };
const FRESH_MS = 30_000;

async function ask(list: boolean): Promise<Answer | null> {
  try {
    const response = await fetch(`/menu/avisos${list ? "?lista=1" : ""}`, { cache: "no-store" });
    if (!response.ok) return null;
    const answer = (await response.json()) as Answer;
    last = { unread: answer.unread, at: Date.now() };
    return answer;
  } catch {
    return null; // sem sinal
  }
}

/** Sininho: menções, respostas e comentários nas minhas ações. */
export function NoticesBell() {
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Notice[] | "erro" | null>(null);
  const refresh = async (list: boolean) => {
    const answer = await ask(list);
    if (answer) setUnread(answer.unread);
    if (list) setItems(answer?.items ?? "erro");
  };
  useEffect(() => {
    let current = true;
    const count = async (force: boolean) => {
      const fresh = !force && Date.now() - last.at < FRESH_MS;
      const answer = fresh ? last : await ask(false);
      if (current && answer) setUnread(answer.unread);
    };
    const onVisible = () => document.visibilityState === "visible" && void count(false);
    void count(false);
    const stop = onNoticesRead(() => void count(true));
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      current = false;
      stop();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  const readAll = async () => {
    const result = await readAllNotices();
    if (result.error) toast.error(result.error);
    await refresh(true);
  };

  return (
    <HeaderPanel
      floating
      className="geas-notices"
      buttonClassName="geas-notices__button"
      panelClassName="geas-notices__content"
      label={unread ? `Avisos: ${unread} ${unread === 1 ? "não lido" : "não lidos"}` : "Avisos"}
      title="Avisos"
      onOpen={() => {
        setItems(null);
        void refresh(true);
      }}
      button={() => (
        <>
          <IconBell size={20} aria-hidden />
          {unread > 0 && (
            <span className="geas-notices__count num" aria-hidden>
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </>
      )}
    >
      {(close) => (
        <>
          <div className="flex min-h-11 items-center justify-between gap-2 border-b px-3.5 py-1.5">
            <h2 className="m-0 text-sm font-semibold">Avisos</h2>
            {unread > 0 && (
              <Button variant="ghost" size="sm" className="touch-target" onClick={readAll}>
                Marcar todos como lidos
              </Button>
            )}
          </div>
          {items === null || items === "erro" || !items.length ? (
            <p className="m-0 px-3.5 py-4 text-sm text-muted-foreground" role="status">
              {items === null
                ? "Carregando…"
                : items === "erro"
                  ? "Não foi possível carregar os avisos."
                  : "Nenhum aviso. Aqui aparecem as menções a você, as respostas e os comentários nas suas ações."}
            </p>
          ) : (
            <ul className="m-0 list-none divide-y p-0">
              {items.map((notice) => (
                <li key={notice.commentId}>
                  <Link
                    href={notice.href}
                    className="grid grid-cols-[0.5rem_minmax(0,1fr)] gap-x-2.5 px-3.5 py-2.5 text-sm text-foreground no-underline hover:bg-muted"
                    onClick={() => {
                      close();
                      // já na página dela: não há navegação, e a conversa precisa reler
                      const url = new URL(notice.href, window.location.origin);
                      if (url.pathname === window.location.pathname) setTimeout(announceOpenComment, 100);
                    }}
                  >
                    <span aria-hidden className={cn("mt-1.5 size-2 rounded-full", !notice.read && "bg-primary")} />
                    <span className="min-w-0">
                      {!notice.read && <span className="sr-only">Não lido: </span>}
                      <span className={cn("block", !notice.read && "font-medium")}>
                        {noticeText(notice)} <strong className="font-semibold">{notice.title}</strong>
                      </span>
                      <span className="line-clamp-2 text-muted-foreground">{notice.excerpt}</span>
                      <time dateTime={notice.createdAt} className="num text-xs text-muted-foreground">
                        {WHEN.format(new Date(notice.createdAt))}
                      </time>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </HeaderPanel>
  );
}
