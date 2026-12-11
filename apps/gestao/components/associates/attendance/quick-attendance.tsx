"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { IconChevronLeft, IconChevronRight, IconCloudUpload } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { saveRollCall, setSectionOff } from "@/app/(associados)/associados/frequencia/actions";
import { useOnline } from "@/components/shell/quick-search";
import { longDay, type RollCall, type YouthMark } from "@/lib/associates/attendance";
import { enqueue, isConnectionError, listQueue, offlineQueueAvailable, removeQueued } from "@/lib/offline-queue";

type Row = { associateId: string; name: string; mark: YouthMark | null };
export type RollSection = { id: string; name: string; off: boolean; rows: Row[] };

/** Marcas que a chamada não sobrescreve quando a caixa fica vazia (já dizem algo além de "faltou"). */
const KEEP: Partial<Record<YouthMark, string>> = { fj: "FJ", averiguar: "?", na: "–" };

const tally = (present: number, absent: number) =>
  `${present} ${present === 1 ? "presente" : "presentes"}, ${absent} ${absent === 1 ? "falta" : "faltas"}`;

/** Chave da chamada na fila: uma por pessoa, seção e sábado (a nova troca a anterior). */
const rollCallKey = (userId: string, call: Pick<RollCall, "sectionId" | "day">) =>
  `frequencia:${userId}:${call.sectionId}:${call.day}`;

/**
 * Chamada de um sábado no registro rápido: as seções em abas (todas já na tela, para abrir sem sinal), o sábado com
 * setas e a chamada em caixas de marcar.
 */
export function QuickAttendance({
  day,
  latest,
  sections,
  initialSection,
  previous,
  next,
  position,
  userId,
}: {
  day: string;
  latest: string;
  sections: RollSection[];
  initialSection: string;
  previous: string;
  next: string | null;
  position: string;
  userId: string;
}) {
  const [current, setCurrent] = useState(initialSection);
  const online = useOnline();
  const href = (sabado: string) => `/rapido/frequencia?${new URLSearchParams({ secao: current, sabado })}`;
  const arrow = cn(buttonVariants({ variant: "ghost", size: "icon-lg" }), "size-11");

  return (
    <>
      <div role="tablist" aria-label="Seção" className="grid grid-cols-2 gap-2">
        {sections.map((s) => (
          <Button
            key={s.id}
            role="tab"
            aria-selected={s.id === current}
            variant={s.id === current ? "default" : "outline"}
            size="lg"
            className="h-11 whitespace-nowrap"
            onClick={() => {
              setCurrent(s.id);
              // a URL acompanha (recarregar volta à mesma seção) sem navegar: funciona sem sinal
              window.history.replaceState(
                null,
                "",
                `/rapido/frequencia?${new URLSearchParams({ secao: s.id, sabado: day })}`,
              );
            }}
          >
            {s.name}
          </Button>
        ))}
      </div>
      <div className="flex items-center gap-2 surface p-1.5">
        {online ? (
          <Link href={href(previous)} aria-label={`Sábado anterior, ${longDay(previous)}`} className={arrow}>
            <IconChevronLeft aria-hidden />
          </Link>
        ) : (
          <span className="size-11" aria-hidden />
        )}
        <p className="m-0 flex-1 text-center">
          <span className="block text-base font-semibold">{longDay(day)}</span>
          <span className="block text-xs text-muted-foreground">
            {online
              ? position
              : day < latest
                ? "sem sinal · tela guardada de outra semana"
                : "sem sinal · só este sábado"}
          </span>
        </p>
        {online && next ? (
          <Link href={href(next)} aria-label={`Próximo sábado, ${longDay(next)}`} className={arrow}>
            <IconChevronRight aria-hidden />
          </Link>
        ) : (
          <span className="size-11" aria-hidden />
        )}
      </div>
      {sections.map((s) => (
        <div key={s.id} role="tabpanel" hidden={s.id !== current}>
          <SectionRoll section={s} day={day} userId={userId} />
        </div>
      ))}
    </>
  );
}

/**
 * Chamada de uma seção: caixa marcada = presente (OK); ao salvar, caixa vazia = falta (F), menos quem já tem FJ, "?"
 * ou "–", que fica como está. Grava só o que mudou, com a marca que a tela mostrava (`base`) para o servidor detectar
 * mudança feita por outra pessoa. Sem sinal, vai para a fila do aparelho (`kind: "frequencia"`) e segue sozinha.
 */
function SectionRoll({ section, day, userId }: { section: RollSection; day: string; userId: string }) {
  const { rows } = section;
  // o que o servidor tem (ou terá, quando a fila enviar): base da próxima gravação
  const [saved, setSaved] = useState(() => new Map(rows.map((r) => [r.associateId, r.mark])));
  const [present, setPresent] = useState(() => new Set(rows.filter((r) => r.mark === "ok").map((r) => r.associateId)));
  const [queued, setQueued] = useState(false);
  const [pending, startTransition] = useTransition();
  const marked = rows.some((r) => saved.get(r.associateId));

  const target = (row: Row): YouthMark => {
    const was = saved.get(row.associateId) ?? null;
    if (present.has(row.associateId)) return "ok";
    return was && KEEP[was] ? was : "f";
  };
  const changes = rows.filter((row) => target(row) !== (saved.get(row.associateId) ?? null));
  const presentCount = rows.filter((row) => present.has(row.associateId)).length;
  const absentCount = rows.filter((row) => target(row) === "f").length;
  const allPresent = rows.length > 0 && presentCount === rows.length;

  const toggle = (id: string, checked: boolean) =>
    setPresent((list) => {
      const next = new Set(list);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  const save = () => {
    const call: RollCall = {
      sectionId: section.id,
      day,
      cells: changes.map((row) => ({
        associateId: row.associateId,
        want: target(row) as "ok" | "f",
        base: saved.get(row.associateId) ?? null,
      })),
    };
    const summary = tally(presentCount, absentCount);
    const applied = new Map(rows.map((row) => [row.associateId, target(row)] as const));
    const key = rollCallKey(userId, call);
    startTransition(async () => {
      try {
        if (offlineQueueAvailable() && !navigator.onLine) throw new TypeError("offline");
        const result = await saveRollCall(call);
        if (result.error) {
          toast.error(result.error);
          return;
        }
        // gravou com sinal: uma chamada desta seção e sábado que estava na fila não vale mais
        if (queued) await removeQueued(key).catch(() => {});
        setQueued(false);
        setSaved(applied);
        toast.success(`Frequência salva: ${summary}.`);
      } catch (error) {
        if (!offlineQueueAvailable() || !isConnectionError(error)) throw error;
        // outra chamada desta seção e sábado ainda na fila: a base continua a de antes (a que o servidor tem)
        const earlier = (await listQueue(userId).catch(() => [])).find((item) => item.key === key);
        const payload =
          earlier?.kind === "frequencia" ? { ...call, cells: mergeCells(earlier.payload.cells, call.cells) } : call;
        await enqueue({
          kind: "frequencia",
          key,
          userId,
          label: `Frequência: ${section.name} · ${longDay(day)} · ${summary}`,
          payload,
        });
        if (!queued) toast.info("Sem sinal: chamada guardada na fila. Vai sozinha quando a conexão voltar.");
        setQueued(true);
        setSaved(applied);
      }
    });
  };

  const changeOff = async (value: boolean) => {
    if (!navigator.onLine) {
      toast.error("Sem sinal: marcar sábado sem atividade precisa de conexão.");
      return;
    }
    // a confirmação fica fora da transição: dentro dela o diálogo só apareceria depois que a transição acabasse
    if (value) {
      const ok = await confirmAction({
        title: `Sem atividade em ${section.name}?`,
        description: `${longDay(day)} fica marcado como sábado sem atividade nesta seção${marked ? "; as marcas já lançadas continuam guardadas" : ""}.`,
        confirmLabel: "Sem atividade",
      });
      if (!ok) return;
    }
    startTransition(async () => {
      const result = await setSectionOff(section.id, day, value);
      if (result.error) toast.error(result.error);
    });
  };

  if (section.off)
    return (
      <div className="flex flex-col items-center gap-3 surface px-4 py-8 text-center">
        <span className="h-6 w-10 rounded-sm bg-[repeating-linear-gradient(135deg,var(--color-border)_0_2px,transparent_2px_6px)]" />
        <p className="m-0 text-sm">
          <strong className="font-semibold">Sem atividade</strong> em {section.name} neste sábado.
        </p>
        <Button variant="outline" size="lg" disabled={pending} onClick={() => changeOff(false)}>
          Teve atividade
        </Button>
      </div>
    );

  if (rows.length === 0)
    return (
      <p className="m-0 surface px-4 py-8 text-center text-sm text-muted-foreground">
        Nenhum jovem em {section.name} neste sábado.
      </p>
    );

  const idOf = (associateId: string) => `quick-${section.id}-${associateId}`;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {queued && (
        <p role="status" className="m-0 flex items-center gap-2 surface px-4 py-2.5 text-sm">
          <IconCloudUpload className="size-4 shrink-0 text-primary" aria-hidden />
          Na fila do aparelho: vai quando a conexão voltar.
        </p>
      )}
      <div className="surface">
        <div className="flex items-center gap-3 border-b px-4 py-2">
          <Checkbox
            id={`quick-all-${section.id}`}
            checked={allPresent}
            onCheckedChange={(checked) => setPresent(checked ? new Set(rows.map((row) => row.associateId)) : new Set())}
            className="size-5"
          />
          <label htmlFor={`quick-all-${section.id}`} className="flex-1 py-1.5 text-sm font-semibold">
            Todos presentes
          </label>
          <span className="num text-xs text-muted-foreground">
            {presentCount} de {rows.length}
          </span>
        </div>
        <ul className="m-0 list-none p-0">
          {rows.map((row) => {
            const checked = present.has(row.associateId);
            const was = saved.get(row.associateId);
            const kept = !checked && was ? was : null;
            return (
              <li key={row.associateId} className="border-t first:border-t-0">
                <label
                  htmlFor={idOf(row.associateId)}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2 active:bg-muted",
                    checked && "bg-success-soft",
                  )}
                >
                  <Checkbox
                    id={idOf(row.associateId)}
                    checked={checked}
                    onCheckedChange={(value) => toggle(row.associateId, !!value)}
                    className="size-5"
                  />
                  <span className="min-w-0 flex-1 text-base">{row.name}</span>
                  {kept && KEEP[kept] && (
                    <span className="shrink-0 text-xs font-semibold text-muted-foreground">{KEEP[kept]}</span>
                  )}
                  {kept === "f" && <span className="shrink-0 text-xs font-semibold text-destructive">F</span>}
                </label>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="sticky bottom-0 -mx-1 flex items-center gap-2 bg-background/95 px-1 py-2 backdrop-blur">
        <Button type="submit" size="lg" className="h-11 flex-1" disabled={pending || changes.length === 0}>
          {pending
            ? "Salvando…"
            : changes.length === 0
              ? marked
                ? queued
                  ? "Na fila"
                  : "Tudo salvo"
                : "Nada para salvar"
              : `Salvar · ${tally(presentCount, absentCount)}`}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11"
          disabled={pending}
          onClick={() => changeOff(true)}
        >
          Sem atividade
        </Button>
      </div>
    </form>
  );
}

/** Junta a chamada nova à que já estava na fila: vale a marca nova, mas a `base` é a de antes (a do servidor). */
function mergeCells(earlier: RollCall["cells"], later: RollCall["cells"]): RollCall["cells"] {
  const byId = new Map(earlier.map((cell) => [cell.associateId, cell]));
  for (const cell of later) {
    const before = byId.get(cell.associateId);
    byId.set(cell.associateId, { ...cell, base: before ? before.base : cell.base });
  }
  return [...byId.values()];
}
