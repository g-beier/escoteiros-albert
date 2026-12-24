"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@geas/ui/components/tooltip";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { cn } from "@geas/ui/lib/utils";
import { RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { reviewItems, setCheck } from "@/app/(acoes)/acoes/actions";
import { useToday } from "@/components/shell/use-today";
import {
  enqueue,
  isConnectionError,
  listQueue,
  offlineQueueAvailable,
  onQueueChange,
  removeQueued,
  type QueuedItem,
} from "@/lib/offline-queue";
import { normalizeCheck, type CheckState } from "@/lib/tasks/checks";
import { cellText, type GridCellView, type MonthCard } from "@/lib/tasks/monthly";
import { CHECK_HELP, CHECK_LABELS, CHECK_VALUES, type CheckValue } from "@/lib/tasks/model";
import { checkConfirmable, checkToConfirm } from "@/lib/tasks/review";

type CellKey = {
  taskId: string;
  period: string | null;
  stageId: string | null;
  sectionId: string | null;
  associateId: string | null;
};

/** Identifica uma caixa (ação × período × seção/pessoa), igual nos campos do formulário e na fila. */
const keyOf = (k: CellKey) => [k.taskId, k.period, k.stageId, k.sectionId, k.associateId].map((v) => v ?? "").join("|");

const keyOfPayload = (payload: [string, string][]) => {
  const get = (name: string) => payload.find(([k]) => k === name)?.[1] || null;
  return keyOf({
    taskId: get("taskId") ?? "",
    period: get("period"),
    stageId: get("stageId"),
    sectionId: get("sectionId"),
    associateId: get("associateId"),
  });
};

type QueuedMark = { key: string; check: CheckState };

/** Marcas desta pessoa esperando na fila (sem sinal), por caixa; acompanha a fila nesta aba e nas outras. */
function useQueuedMarks(userId: string | undefined) {
  const [marks, setMarks] = useState<Map<string, QueuedMark>>(new Map());
  useEffect(() => {
    if (!userId || !offlineQueueAvailable()) return;
    let alive = true;
    const load = async () => {
      const items = await listQueue(userId).catch((): QueuedItem[] => []);
      const next = new Map<string, QueuedMark>();
      for (const item of items) {
        if (item.kind !== "marca") continue;
        const get = (name: string) => item.payload.find(([k]) => k === name)?.[1] ?? null;
        next.set(keyOfPayload(item.payload), {
          key: item.key,
          check: normalizeCheck({ value: get("value") as CheckValue | null, doneOn: get("doneOn"), note: get("note") }),
        });
      }
      if (alive) setMarks(next);
    };
    void load();
    const stop = onQueueChange(() => void load());
    return () => {
      alive = false;
      stop();
    };
  }, [userId]);
  return marks;
}

/**
 * Grade compacta do acompanhamento, como a planilha: linhas = grupo, seções ou pessoas; colunas = meses, etapas ou
 * uma só, todas com a mesma largura (6rem) e alinhadas à direita. As caixas levam a cor da seção (ou do responsável);
 * o nome da linha fica sem fundo. Cada caixa mostra só o que foi preenchido ("4.4", "OK", "NÃO" em vermelho, "-----"
 * ou vazio) e um canto marcado quando tem observação; quem pode marcar clica (ou Enter) e abre um editor pequeno.
 * Sem sinal (com `userId`), a marca vai para a fila do aparelho (lib/offline-queue.ts, `kind: "marca"`, com a marca
 * que a pessoa viu como `base`) e a caixa mostra o valor da fila com contorno tracejado até ser enviada.
 */
/** Acima disto o nome da etapa não cabe em duas linhas da coluna: corta com reticências e mostra inteiro no hover/foco. */
const LONG_LABEL = 20;

/** Nome da coluna (mês ou etapa) em até duas linhas; o longo ("CONFERÊNCIA DO PERCENTUAL ANUAL") abre num tooltip. */
function ColumnLabel({ label }: { label: string }) {
  if (label.length <= LONG_LABEL) return <span className="line-clamp-2 hyphens-auto">{label}</span>;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            className="line-clamp-2 cursor-help rounded-sm hyphens-auto outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        }
      >
        {label}
      </TooltipTrigger>
      <TooltipContent className="max-w-64 justify-center text-center">{label}</TooltipContent>
    </Tooltip>
  );
}

/** Uma caixa só (um período, sem linhas de seção ou pessoa): vai na mesma linha do título, colada à Data (Doc 04). */
export function isSingleBox(card: Pick<MonthCard, "columns" | "rows">) {
  return card.columns.length === 1 && card.rows.length === 1 && !card.rows[0].label;
}

/** Seções (ou pessoas) num período só: uma faixa "ALCATEIA [ ] TROPA ESCOTEIRA [ ] …" no lugar da matriz. */
const isStrip = (card: Pick<MonthCard, "columns" | "rows">) =>
  card.columns.length === 1 && card.rows.length > 1 && card.rows.some((r) => r.label);

/** Etapas de uma linha só (grupo): "2º BIMESTRE [ ] 3º BIMESTRE [ ] …", o nome ao lado da caixa (Doc 04). */
const isStageStrip = (card: Pick<MonthCard, "columns" | "rows">) =>
  card.rows.length === 1 && !card.rows[0].label && card.columns.length > 1 && card.columns.every((c) => c.stageId);

export function CheckGrid({
  card,
  canMark,
  canReview = false,
  userId,
  onSaved,
  className = "px-3 pt-1 pb-3",
}: {
  card: MonthCard;
  canMark: boolean;
  /** Editor das Ações: revisa a marca gravada por Colaborador ou pela fila (050). */
  canReview?: boolean;
  userId?: string;
  /** Depois de cada gravação com sinal (a janela do Calendário pede o cartão de novo). */
  onSaved?: () => void;
  /** Respiro em volta da grade (a caixa única na linha do título vai sem). */
  className?: string;
}) {
  const { columns, rows, cells } = card;
  const today = useToday(card.today);
  const queued = useQueuedMarks(userId);
  const hasHeader = columns.some((c) => c.label || c.sub);
  const hasRowLabels = rows.some((r) => r.label);
  const cellAt = (r: number, i: number) => {
    const row = rows[r];
    const c = columns[i];
    return (
      <Cell
        userId={userId}
        onSaved={onSaved}
        queued={
          queued.get(
            keyOf({
              taskId: card.task.id,
              period: c.period,
              stageId: c.stageId,
              sectionId: row.sectionId,
              associateId: row.associateId,
            }),
          ) ?? null
        }
        card={card}
        period={c.period}
        stageId={c.stageId}
        sectionId={row.sectionId}
        associateId={row.associateId}
        cell={cells[r][i]}
        label={[row.label, c.label].filter(Boolean).join(", ") || card.task.title}
        canMark={canMark && !cells[r][i].na}
        canReview={canReview}
        today={today}
      />
    );
  };
  if (isSingleBox(card)) {
    const column = columns[0];
    const period = [column.label, column.sub].filter(Boolean).join(" · ");
    // caixa única na linha do título: o período à esquerda dela, para a caixa ficar na altura do título
    return (
      <div className={cn("flex items-center gap-2", className)}>
        {period && (
          <span
            className={cn(
              "text-xs leading-tight font-medium uppercase",
              column.current ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {period}
          </span>
        )}
        <div
          className="relative w-24 border border-foreground/30 text-center text-xs"
          style={{ background: rows[0].fill ?? column.fill ?? card.fill }}
          role="group"
          aria-label={`Acompanhamento: ${card.task.title}`}
        >
          {cellAt(0, 0)}
        </div>
      </div>
    );
  }
  if (isStrip(card) || isStageStrip(card)) {
    const bySection = isStrip(card);
    const column = columns[0];
    // seções num período: o nome de cada seção; etapas numa linha: o nome de cada etapa (os meses no hover)
    const pairs = bySection
      ? rows.map((row, r) => ({
          key: row.key,
          label: row.label,
          title: undefined,
          upper: !row.associateId,
          current: false,
          fill: row.fill ?? column.fill ?? card.fill,
          cell: cellAt(r, 0),
        }))
      : columns.map((c, i) => ({
          key: c.key,
          label: c.label,
          title: c.sub,
          upper: true,
          current: c.current,
          fill: rows[0].fill ?? c.fill ?? card.fill,
          cell: cellAt(0, i),
        }));
    const period = bySection ? [column.label, column.sub].filter(Boolean).join(" · ") : "";
    // pela largura do grupo (container query): estreito, um par por linha como a matriz; largo, todos numa linha
    return (
      <div className={className} role="group" aria-label={`Acompanhamento: ${card.task.title}`}>
        <div className="flex flex-col items-end @3xl:flex-row @3xl:flex-wrap @3xl:items-center @3xl:justify-end @3xl:gap-x-5 @3xl:gap-y-1.5">
          {/* o período da faixa abre a linha (estreito: em cima da coluna) */}
          {period && (
            <span
              className={cn(
                "mb-1 text-xs leading-tight font-medium uppercase @3xl:mb-0",
                column.current ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {period}
            </span>
          )}
          {pairs.map((pair, i) => (
            <div key={pair.key} className="flex items-center">
              <span
                className={cn(
                  "pr-2 text-right text-xs font-semibold whitespace-nowrap",
                  pair.upper ? "uppercase" : "normal-case",
                  !bySection && !pair.current && "text-muted-foreground",
                )}
                title={pair.title}
              >
                {pair.label}
              </span>
              <div
                className={cn(
                  "relative w-24 border border-foreground/30 text-center text-xs",
                  i > 0 && "max-@3xl:-mt-px",
                )}
                style={{ background: pair.fill }}
              >
                {pair.cell}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table
        className="ml-auto w-auto min-w-0 border-separate border-spacing-0 text-xs"
        aria-label={`Acompanhamento: ${card.task.title}`}
      >
        {hasHeader && (
          <thead>
            <tr>
              {hasRowLabels && <th className="border-0 bg-transparent" aria-hidden />}
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    "check-head",
                    !c.sub && "whitespace-nowrap",
                    c.current ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  <ColumnLabel label={c.label} />
                  {c.sub && <span className="block text-xs font-normal text-muted-foreground">{c.sub}</span>}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, r) => (
            <tr key={row.key}>
              {hasRowLabels && (
                <th
                  scope="row"
                  className={cn(
                    "border-0 bg-transparent py-1 pr-3 pl-2 text-right text-xs font-semibold whitespace-nowrap",
                    row.associateId ? "normal-case" : "uppercase",
                  )}
                >
                  {row.label}
                </th>
              )}
              {columns.map((c, i) => (
                <td
                  key={c.key}
                  className={cn("check-box", r === 0 && "border-t", i === columns.length - 1 && "border-r")}
                  style={{ background: row.fill ?? c.fill ?? card.fill }}
                >
                  {cellAt(r, i)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type CellProps = {
  canReview: boolean;
  today: string;
  onSaved?: () => void;
  userId?: string;
  queued: QueuedMark | null;
  card: MonthCard;
  period: string | null;
  stageId: string | null;
  sectionId: string | null;
  associateId: string | null;
  cell: GridCellView;
  label: string;
  canMark: boolean;
};

/** O que a caixa mostra (texto, tom, avisos), igual parada ou com o editor montado. */
function cellView({ queued, cell, today }: Pick<CellProps, "queued" | "cell" | "today">) {
  // a marca na fila (sem sinal) vale sobre a da tela até ser enviada
  const check: CheckState | null = queued ? queued.check : cell.check;
  // prevista = gravada com data futura; passado o dia, a confirmar (só a marca do servidor: a da fila ainda não foi)
  const server = queued ? null : cell.check;
  const planned = !!server?.planned;
  const toConfirm = checkToConfirm(server, today);
  const confirmable = checkConfirmable(server, today);
  const toReview = !!server?.toReview;
  const tone = cn(
    "check-value",
    check?.value === "nao" && "text-destructive",
    planned && "font-normal italic",
    toConfirm && "text-attention-soft-foreground underline decoration-dotted underline-offset-2",
    queued && "outline-2 -outline-offset-4 outline-foreground/50 outline-dashed",
  );
  const text = queued ? cellText({ check: queued.check, na: cell.na }) : cell.text;
  const status = [
    queued && "na fila para enviar",
    planned && (toConfirm ? "prevista, a confirmar se aconteceu" : "prevista"),
    toReview && "para revisar",
  ].filter(Boolean) as string[];
  const queuedNote = status.length ? ` (${status.join(", ")})` : "";
  const title = [check?.note, ...status].filter(Boolean).join(" · ") || undefined;
  // canto marcado quando há observação (como o comentário da planilha)
  const noteMark = (
    <>
      {check?.note && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-0 right-0 size-0 border-t-[6px] border-l-[6px] border-t-foreground/60 border-l-transparent"
        />
      )}
      {/* para revisar: ponto no canto de baixo, como o "para revisar" das outras listas */}
      {toReview && (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0.5 left-0.5 size-1.5 rounded-full bg-caution"
        />
      )}
    </>
  );
  return { check, server, planned, toConfirm, confirmable, toReview, tone, text, queuedNote, title, noteMark };
}

const cellLabel = (label: string, { text, check, queuedNote }: ReturnType<typeof cellView>) =>
  `${label}: ${text || "sem marca"}${check?.note ? `, ${check.note}` : ""}${queuedNote}`;
const CELL_BUTTON = "check-button";

/**
 * Uma caixa. Parada, é só um botão: o editor e o menu do clique direito são montados no primeiro uso, porque o ano inteiro
 * tem mais de mil caixas e cada uma, mesmo fechada, custava dezenas de hooks no servidor e na hidratação.
 */
function Cell(props: CellProps) {
  const { canMark, label } = props;
  const [opened, setOpened] = useState<"editor" | { x: number; y: number } | null>(null);
  const wrapper = useRef<HTMLSpanElement>(null);
  // clique direito: com o menu já montado, repete o evento para ele abrir no mesmo ponto
  useEffect(() => {
    if (!opened || opened === "editor") return;
    wrapper.current?.querySelector("button")?.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        button: 2,
        clientX: opened.x,
        clientY: opened.y,
      }),
    );
  }, [opened]);
  const view = cellView(props);
  if (!canMark)
    return (
      <>
        <span className={view.tone} title={view.title}>
          {view.text}
          {props.queued && <span className="sr-only">{view.queuedNote}</span>}
        </span>
        {view.noteMark}
      </>
    );
  return (
    <span
      ref={wrapper}
      className="contents"
      onContextMenu={
        opened
          ? undefined
          : (event) => {
              event.preventDefault();
              setOpened({ x: event.clientX, y: event.clientY });
            }
      }
    >
      {opened ? (
        <CellEditor {...props} defaultOpen={opened === "editor"} />
      ) : (
        <>
          {view.noteMark}
          <button
            type="button"
            className={cn(view.tone, CELL_BUTTON)}
            aria-label={cellLabel(label, view)}
            aria-haspopup="dialog"
            aria-expanded={false}
            title={view.title}
            onClick={() => setOpened("editor")}
          >
            {view.text || <span className="sr-only">Marcar</span>}
          </button>
        </>
      )}
    </span>
  );
}

function CellEditor({
  userId,
  queued,
  card,
  period,
  stageId,
  sectionId,
  associateId,
  cell,
  label,
  canMark,
  canReview,
  today,
  onSaved,
  defaultOpen,
}: CellProps & { defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [pending, start] = useTransition();
  const view = cellView({ queued, cell, today });
  const { check, server, planned, confirmable, toReview, tone, text, title, noteMark } = view;
  // rascunho do editor: marca, data e observação, gravadas sozinhas (com espera curta) e ao fechar
  const [value, setValue] = useState<CheckValue | null>(check?.value ?? null);
  const [doneOn, setDoneOn] = useState(check?.doneOn ?? "");
  const [note, setNote] = useState(check?.note ?? "");
  /** O último conteúdo enviado (ou o que a caixa tinha ao abrir): igual a ele, não se envia de novo. */
  const [lastSent, setLastSent] = useState(() =>
    JSON.stringify([check?.value ?? null, check?.doneOn ?? "", check?.note ?? ""]),
  );
  const [sentOnce, setSentOnce] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => void>(() => {});
  const draftDone = value === "na" ? "" : doneOn;
  const draftKey = JSON.stringify([value, draftDone, note.trim()]);
  // NÃO com data futura: o banco recusa (só OK ou a data sozinha ficam previstas)
  const dateError = value === "nao" && draftDone > today ? "NÃO não leva data futura." : null;
  const unsaved = open && draftKey !== lastSent && !dateError;
  /**
   * Grava com debounce: a marca e a data depois de 300 ms (cliques seguidos viram um envio só), a observação 800 ms depois da
   * última tecla. Fechar o editor grava na hora o que faltar. Cada gravação recarrega a tela do mês, por isso a espera.
   */
  useEffect(() => {
    if (!open || !canMark || !unsaved) return;
    const [, , sentNote] = JSON.parse(lastSent || '[null,"",""]') as [unknown, string, string];
    timer.current = setTimeout(() => flushRef.current(), note.trim() !== sentNote ? 800 : 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [open, canMark, unsaved, draftKey, note, lastSent]);
  const save = (value: CheckValue | null, nextDone: string, nextNote: string, close = true) => {
    const data = new FormData();
    data.set("taskId", card.task.id);
    if (period) data.set("period", period);
    if (stageId) data.set("stageId", stageId);
    if (sectionId) data.set("sectionId", sectionId);
    if (associateId) data.set("associateId", associateId);
    data.set("value", value ?? "");
    data.set("doneOn", nextDone);
    data.set("note", nextNote);
    start(async () => {
      try {
        if (userId && offlineQueueAvailable() && !navigator.onLine) throw new TypeError("offline");
        const result = await setCheck({}, data);
        if (result.error) toast.error(result.error);
        else {
          // gravou com sinal: uma marca antiga desta caixa na fila não vale mais
          if (queued) await removeQueued(queued.key).catch(() => {});
          onSaved?.();
          if (close) setOpen(false);
        }
      } catch (error) {
        if (!userId || !offlineQueueAvailable() || !isConnectionError(error)) throw error;
        await queue(data, value, nextDone, nextNote, close);
      }
    });
  };

  /**
   * Sem sinal: guarda na fila com a marca que a tela mostra do servidor (`base`), trocando uma marca anterior desta
   * caixa que ainda não foi (a fila manda só a última).
   */
  const queue = async (
    data: FormData,
    value: CheckValue | null,
    nextDone: string,
    nextNote: string,
    close: boolean,
  ) => {
    if (!userId) return;
    const base = normalizeCheck(cell.check);
    const payload = [...data.entries()].map(([k, v]) => [k, String(v)] as [string, string]);
    payload.push(["base", JSON.stringify(base)]);
    const shown = normalizeCheck({ value, doneOn: nextDone, note: nextNote });
    const what = shown.doneOn || shown.value ? cellText({ check: shown, na: false }) : "limpar";
    if (queued) await removeQueued(queued.key);
    await enqueue({ kind: "marca", userId, label: `Acompanhamento: ${card.task.title} · ${label}: ${what}`, payload });
    // gravações seguidas da mesma caixa trocam a da fila: avisa uma vez só
    if (!queued) toast.info("Sem sinal: marca guardada na fila. Vai sozinha quando a conexão voltar.");
    if (close) setOpen(false);
  };
  const review = () => {
    if (!server?.id) return;
    const data = new FormData();
    data.set("check", server.id);
    start(async () => {
      const result = await reviewItems({}, data);
      if (result.error) toast.error(result.error);
      else {
        onSaved?.();
        setOpen(false);
      }
    });
  };
  /** Envia o rascunho se mudou desde o último envio (sem fechar o editor). */
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (dateError || draftKey === lastSent) return;
    setLastSent(draftKey);
    setSentOnce(true);
    save(value, draftDone, note.trim(), false);
  };
  // o temporizador chama sempre o flush da última renderização
  useEffect(() => {
    flushRef.current = flush;
  });

  const id = `check-${card.task.id}-${period ?? stageId ?? "u"}-${sectionId ?? associateId ?? "g"}`;
  // clique direito: as marcas sem abrir o editor (data e observação continuam no clique normal)
  const quick: RowActionGroups = [
    CHECK_VALUES.map((v) => ({
      label: CHECK_LABELS[v],
      disabled: pending || check?.value === v,
      onSelect: () => save(v, v === "na" ? "" : (check?.doneOn ?? ""), check?.note ?? ""),
    })),
    [
      confirmable && {
        label: "Aconteceu",
        disabled: pending,
        onSelect: () => save("ok", server?.doneOn ?? "", check?.note ?? ""),
      },
      confirmable && { label: "Não aconteceu", disabled: pending, onSelect: () => save("nao", "", check?.note ?? "") },
    ],
    [canReview && toReview && { label: "Marcar revisada", disabled: pending, onSelect: review }],
    [check && { label: "Limpar", disabled: pending, onSelect: () => save(null, "", "") }],
  ];
  return (
    <RowContextMenu groups={quick} render={<span className="contents" />}>
      {noteMark}
      <Popover
        open={open}
        onOpenChange={(next) => {
          // ao abrir, parte da marca atual (a tela pode ter mudado desde a última vez: Limpar, outra pessoa, data gravada)
          if (next) {
            setValue(check?.value ?? null);
            setDoneOn(check?.doneOn ?? "");
            setNote(check?.note ?? "");
            setLastSent(JSON.stringify([check?.value ?? null, check?.doneOn ?? "", check?.note ?? ""]));
            setSentOnce(false);
          } else flush();
          setOpen(next);
        }}
      >
        <PopoverTrigger
          render={
            <button
              type="button"
              className={cn(tone, CELL_BUTTON, pending && "opacity-50")}
              aria-label={cellLabel(label, view)}
              title={title}
            />
          }
        >
          {text || <span className="sr-only">Marcar</span>}
        </PopoverTrigger>
        <PopoverContent className="w-72 gap-2.5">
          <p className="m-0 text-xs font-semibold">{label}</p>
          {planned && (
            <div className="grid gap-1.5 rounded-md bg-muted px-2 py-1.5 text-xs">
              <p className="m-0">
                {confirmable
                  ? `Prevista para ${cell.text}. Aconteceu?`
                  : `Prevista para ${cell.text}. Depois do dia, confirme se aconteceu.`}
              </p>
              {confirmable && (
                <div className="flex gap-1">
                  <Button size="sm" disabled={pending} onClick={() => save("ok", server?.doneOn ?? "", note)}>
                    Aconteceu
                  </Button>
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => save("nao", "", note)}>
                    Não aconteceu
                  </Button>
                </div>
              )}
            </div>
          )}
          {toReview && (
            <div className="flex items-center justify-between gap-2 rounded-md bg-caution-soft px-2 py-1.5 text-xs">
              <span>Para revisar</span>
              {canReview && (
                <Button size="sm" variant="outline" disabled={pending} onClick={review}>
                  Marcar revisada
                </Button>
              )}
            </div>
          )}
          <form
            className="grid gap-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              // Enter: grava o que faltar e fecha
              flush();
              setOpen(false);
            }}
          >
            <ToggleGroup
              variant="outline"
              aria-label="Marca"
              value={value ? [value] : []}
              // escolher de novo a marca escolhida a desmarca (fica só a data, ou nada)
              onValueChange={(next) => {
                const v = (next[0] as CheckValue | undefined) ?? null;
                setValue(v);
                if (v === "na") setDoneOn("");
              }}
            >
              {CHECK_VALUES.map((v) => (
                <ToggleGroupItem
                  key={v}
                  value={v}
                  title={CHECK_HELP[v]}
                  className={cn(
                    "min-w-12",
                    v === "nao" &&
                      "text-destructive aria-pressed:border-destructive aria-pressed:bg-destructive aria-pressed:text-destructive-foreground aria-pressed:hover:bg-destructive/90 aria-pressed:hover:text-destructive-foreground",
                  )}
                >
                  {CHECK_LABELS[v]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div className="grid gap-1">
              <Label htmlFor={`${id}-done`}>Feita em</Label>
              <Input
                id={`${id}-done`}
                type="date"
                value={doneOn}
                disabled={value === "na"}
                onChange={(e) => setDoneOn(e.target.value)}
                aria-describedby={`${id}-done-help`}
                aria-invalid={dateError ? true : undefined}
                className="h-8 num"
              />
              <p
                id={`${id}-done-help`}
                className={cn("m-0 text-xs", dateError ? "font-medium text-destructive" : "text-muted-foreground")}
              >
                {dateError ??
                  (value === "na" ? "“-----” não leva data." : "Data futura fica prevista, para confirmar depois.")}
              </p>
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`${id}-note`}>Observação</Label>
              <Input
                id={`${id}-note`}
                value={note}
                maxLength={500}
                onChange={(e) => setNote(e.target.value)}
                className="h-8"
              />
            </div>
            <div className="flex items-center justify-between gap-2 border-t pt-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={pending || !check}
                onClick={() => {
                  setLastSent(JSON.stringify([null, "", ""]));
                  save(null, "", "");
                }}
                title="Apaga a marca, a data e a observação"
              >
                Limpar
              </Button>
              <div className="flex items-center gap-2">
                <span role="status" className="text-xs text-muted-foreground">
                  {/* "Salvando…" só com o envio em andamento; durante a espera (digitando) e antes do 1º envio, nada; "Salvo!" quando tudo foi */}
                  {pending ? "Salvando…" : unsaved ? "" : sentOnce ? "Salvo!" : ""}
                </span>
                <Button type="submit" size="sm" variant="outline">
                  Fechar
                </Button>
              </div>
            </div>
          </form>
        </PopoverContent>
      </Popover>
    </RowContextMenu>
  );
}
