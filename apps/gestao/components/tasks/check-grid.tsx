"use client";

import { useEffect, useState, useTransition } from "react";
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
export function CheckGrid({
  card,
  canMark,
  canReview = false,
  userId,
}: {
  card: MonthCard;
  canMark: boolean;
  /** Editor das Ações: revisa a marca gravada por Colaborador ou pela fila (050). */
  canReview?: boolean;
  userId?: string;
}) {
  const { columns, rows, cells } = card;
  const today = useToday(card.today);
  const queued = useQueuedMarks(userId);
  const hasHeader = columns.some((c) => c.label);
  const hasRowLabels = rows.some((r) => r.label);
  return (
    <div className="overflow-x-auto px-3 pt-1 pb-3">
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
                    "w-24 max-w-24 min-w-24 border-0 bg-transparent px-1 py-1 text-center align-bottom text-[11px] leading-tight font-medium uppercase",
                    !c.sub && "whitespace-nowrap",
                    c.current ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {c.label}
                  {c.sub && <span className="block text-[11px] font-normal text-muted-foreground">{c.sub}</span>}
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
                  className="border-0 bg-transparent py-1 pr-3 pl-2 text-right text-[11px] font-semibold whitespace-nowrap uppercase"
                >
                  {row.label}
                </th>
              )}
              {columns.map((c, i) => (
                <td
                  key={c.key}
                  className={cn(
                    "relative w-24 max-w-24 min-w-24 border-0 border-b border-l border-foreground/30 p-0 text-center",
                    r === 0 && "border-t",
                    i === columns.length - 1 && "border-r",
                  )}
                  style={{ background: row.fill ?? card.fill }}
                >
                  <Cell
                    userId={userId}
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
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cell({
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
}: {
  canReview: boolean;
  today: string;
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
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  // a marca na fila (sem sinal) vale sobre a da tela até ser enviada
  const check: CheckState | null = queued ? queued.check : cell.check;
  const [doneOn, setDoneOn] = useState(check?.doneOn ?? "");
  const [note, setNote] = useState(check?.note ?? "");
  // prevista = gravada com data futura; passado o dia, a confirmar (só a marca do servidor: a da fila ainda não foi)
  const server = queued ? null : cell.check;
  const planned = !!server?.planned;
  const toConfirm = checkToConfirm(server, today);
  const confirmable = checkConfirmable(server, today);
  const toReview = !!server?.toReview;
  const tone = cn(
    "block min-h-7 w-full px-1 py-1 num text-sm font-semibold whitespace-nowrap text-foreground",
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
  if (!canMark)
    return (
      <>
        <span className={tone} title={title}>
          {text}
          {queued && <span className="sr-only">{queuedNote}</span>}
        </span>
        {noteMark}
      </>
    );

  const save = (value: CheckValue | null, nextDone: string, nextNote: string) => {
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
          setOpen(false);
        }
      } catch (error) {
        if (!userId || !offlineQueueAvailable() || !isConnectionError(error)) throw error;
        await queue(data, value, nextDone, nextNote);
      }
    });
  };

  /**
   * Sem sinal: guarda na fila com a marca que a tela mostra do servidor (`base`), trocando uma marca anterior desta
   * caixa que ainda não foi (a fila manda só a última).
   */
  const queue = async (data: FormData, value: CheckValue | null, nextDone: string, nextNote: string) => {
    if (!userId) return;
    const base = normalizeCheck(cell.check);
    const payload = [...data.entries()].map(([k, v]) => [k, String(v)] as [string, string]);
    payload.push(["base", JSON.stringify(base)]);
    const shown = normalizeCheck({ value, doneOn: nextDone, note: nextNote });
    const what = shown.doneOn || shown.value ? cellText({ check: shown, na: false }) : "limpar";
    if (queued) await removeQueued(queued.key);
    await enqueue({ kind: "marca", userId, label: `Acompanhamento: ${card.task.title} · ${label}: ${what}`, payload });
    toast.info("Sem sinal: marca guardada na fila. Vai sozinha quando a conexão voltar.");
    setOpen(false);
  };
  const review = () => {
    if (!server?.id) return;
    const data = new FormData();
    data.set("check", server.id);
    start(async () => {
      const result = await reviewItems({}, data);
      if (result.error) toast.error(result.error);
      else setOpen(false);
    });
  };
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
            setDoneOn(check?.doneOn ?? "");
            setNote(check?.note ?? "");
          }
          setOpen(next);
        }}
      >
        <PopoverTrigger
          render={
            <button
              type="button"
              className={cn(
                tone,
                "cursor-pointer hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring",
                pending && "opacity-50",
              )}
              aria-label={`${label}: ${text || "sem marca"}${check?.note ? `, ${check.note}` : ""}${queuedNote}`}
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
          <ToggleGroup
            variant="outline"
            aria-label="Marca"
            value={check?.value ? [check.value] : []}
            disabled={pending}
            // a marca já escolhida não se desmarca por aqui (há Limpar)
            onValueChange={(next) => {
              const v = next[0] as CheckValue | undefined;
              if (v) save(v, v === "na" ? "" : doneOn, note);
            }}
          >
            {CHECK_VALUES.map((v) => (
              <ToggleGroupItem
                key={v}
                value={v}
                title={CHECK_HELP[v]}
                className={cn("min-w-12", v === "nao" && "text-destructive")}
              >
                {CHECK_LABELS[v]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="grid gap-1">
            <Label htmlFor={`${id}-done`}>Feita em</Label>
            <p className="m-0 text-[11px] text-muted-foreground">Data futura fica prevista, para confirmar depois.</p>
            <div className="flex gap-1">
              <Input
                id={`${id}-done`}
                type="date"
                value={doneOn}
                onChange={(e) => setDoneOn(e.target.value)}
                className="h-7 num"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={pending || !doneOn}
                onClick={() => save(null, doneOn, note)}
              >
                Salvar
              </Button>
            </div>
          </div>
          <div className="grid gap-1">
            <Label htmlFor={`${id}-note`}>Observação</Label>
            <Input
              id={`${id}-note`}
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save(check?.value ?? null, doneOn, note)}
              className="h-7"
            />
          </div>
          <div className="flex justify-between gap-2 border-t pt-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={pending || (!check && !note && !doneOn)}
              onClick={() => save(null, "", "")}
            >
              Limpar
            </Button>
            <Button size="sm" disabled={pending} onClick={() => save(check?.value ?? null, doneOn, note)}>
              {pending ? "Salvando…" : "Salvar observação"}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </RowContextMenu>
  );
}
