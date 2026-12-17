"use client";

import { type ReactNode, type Ref, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { IconCheck, IconChevronLeft, IconChevronRight, IconCloudUpload, IconMinus, IconX } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { Link } from "@geas/ui/components/link";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { cn } from "@geas/ui/lib/utils";
import { saveRollCall, setSectionOff } from "@/app/(associados)/associados/frequencia/actions";
import { useOnline } from "@/components/shell/quick-search";
import { isRollCallMark, longDay, type RollCall, type RollCallMark, type YouthMark } from "@/lib/associates/attendance";
import { swipeOffset, swipeRelease, swipeThresholds, swipeZone, type SwipeMark } from "@/lib/associates/swipe";
import { enqueue, isConnectionError, listQueue, offlineQueueAvailable, removeQueued } from "@/lib/offline-queue";

type Row = { associateId: string; name: string; mark: YouthMark | null };
export type RollSection = { id: string; name: string; off: boolean; rows: Row[] };

/** Marcas que a chamada não sobrescreve quando a caixa fica vazia (já dizem algo além de "faltou"). */
const KEEP: Partial<Record<YouthMark, string>> = { fj: "FJ", averiguar: "?", na: "–" };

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

/** Marcas que a chamada mostra ao lado do nome (curta, nome por extenso e cor do texto). */
const MARK_INFO: Record<YouthMark, { short: string; label: string; tone: string }> = {
  ok: { short: "OK", label: "Presente", tone: "text-success" },
  f: { short: "F", label: "Falta", tone: "text-destructive" },
  fj: { short: "FJ", label: "Falta justificada", tone: "text-warning" },
  na: { short: "–", label: "Não estava", tone: "text-muted-foreground" },
  averiguar: { short: "?", label: "A averiguar", tone: "text-caution" },
};

/** Botões da tela grande (no lugar das caixas e do arrastar): cor cheia quando escolhido, como a marca. */
const MARK_BUTTONS: { mark: RollCallMark; pressed: string }[] = [
  {
    mark: "ok",
    pressed:
      "aria-pressed:border-success aria-pressed:bg-success aria-pressed:text-success-foreground aria-pressed:hover:bg-success/90 aria-pressed:hover:text-success-foreground",
  },
  {
    mark: "f",
    pressed:
      "aria-pressed:border-destructive aria-pressed:bg-destructive aria-pressed:text-destructive-foreground aria-pressed:hover:bg-destructive/90 aria-pressed:hover:text-destructive-foreground",
  },
  {
    mark: "fj",
    pressed:
      "aria-pressed:border-warning aria-pressed:bg-warning aria-pressed:text-success-foreground aria-pressed:hover:bg-warning/90 aria-pressed:hover:text-success-foreground",
  },
  {
    mark: "na",
    pressed:
      "aria-pressed:border-muted-foreground aria-pressed:bg-muted-foreground aria-pressed:text-background aria-pressed:hover:bg-muted-foreground/90 aria-pressed:hover:text-background",
  },
];

/** Marca que a tela começa mostrando como escolhida (`?` fica guardado: a chamada não o troca sozinha). */
const chosenOf = (mark: YouthMark | null | undefined): RollCallMark | null =>
  mark && isRollCallMark(mark) ? mark : null;

const tally = (present: number, absent: number, justified = 0) =>
  `${present} ${present === 1 ? "presente" : "presentes"}, ${absent} ${absent === 1 ? "falta" : "faltas"}` +
  (justified ? `, ${justified} FJ` : "");

/**
 * Chamada de uma seção. No celular: caixa marcada = presente (OK), e arrastar o nome marca as outras (direita OK, mais
 * longe –; esquerda F, mais longe FJ). Na tela grande: os quatro botões em cada linha. Ao salvar, quem ficou sem marca
 * escolhida leva falta (F), menos quem já tem FJ, "?" ou "–", que fica como está. Grava só o que mudou, com a marca
 * que a tela mostrava (`base`) para o servidor detectar mudança feita por outra pessoa. Sem sinal, vai para a fila do
 * aparelho (`kind: "frequencia"`) e segue sozinha.
 */
function SectionRoll({ section, day, userId }: { section: RollSection; day: string; userId: string }) {
  const { rows } = section;
  // o que o servidor tem (ou terá, quando a fila enviar): base da próxima gravação
  const [saved, setSaved] = useState(() => new Map(rows.map((r) => [r.associateId, r.mark])));
  // marca escolhida na tela; null = nenhuma (ao salvar, F ou a que já estava guardada)
  const [chosen, setChosen] = useState(() => new Map(rows.map((r) => [r.associateId, chosenOf(r.mark)])));
  const [queued, setQueued] = useState(false);
  const [pending, startTransition] = useTransition();
  const marked = rows.some((r) => saved.get(r.associateId));

  const target = (row: Row): YouthMark => {
    const choice = chosen.get(row.associateId);
    if (choice) return choice;
    const was = saved.get(row.associateId) ?? null;
    return was && KEEP[was] ? was : "f";
  };
  const changes = rows.filter((row) => target(row) !== (saved.get(row.associateId) ?? null));
  const count = (mark: YouthMark) => rows.filter((row) => target(row) === mark).length;
  const presentCount = count("ok");
  const absentCount = count("f");
  const justifiedCount = count("fj");
  const allPresent = rows.length > 0 && presentCount === rows.length;

  const choose = (id: string, mark: RollCallMark | null) =>
    setChosen((map) => {
      if (map.get(id) === mark) return map;
      const next = new Map(map);
      next.set(id, mark);
      return next;
    });

  const save = () => {
    const call: RollCall = {
      sectionId: section.id,
      day,
      cells: changes.map((row) => ({
        associateId: row.associateId,
        // só muda o que tem marca escolhida ou vira F: "?" guardado nunca entra aqui
        want: target(row) as RollCallMark,
        base: saved.get(row.associateId) ?? null,
      })),
    };
    const summary = tally(presentCount, absentCount, justifiedCount);
    const applied = new Map(rows.map((row) => [row.associateId, target(row)] as const));
    const settle = () => {
      setSaved(applied);
      setChosen(new Map(rows.map((row) => [row.associateId, chosenOf(applied.get(row.associateId))])));
    };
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
        settle();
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
        settle();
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
      <div className="overflow-hidden surface">
        <div className="flex items-center gap-3 border-b px-4 py-2">
          <Checkbox
            id={`quick-all-${section.id}`}
            checked={allPresent}
            onCheckedChange={(checked) =>
              setChosen(
                (map) =>
                  new Map(
                    rows.map((row) => {
                      const choice = map.get(row.associateId) ?? null;
                      // desmarcar todos solta só os presentes: FJ e – escolhidos continuam
                      return [row.associateId, checked ? "ok" : choice === "ok" ? null : choice];
                    }),
                  ),
              )
            }
            className="size-5"
          />
          <label htmlFor={`quick-all-${section.id}`} className="flex-1 py-1.5 text-sm font-semibold">
            Todos presentes
          </label>
          <span className="num text-xs text-muted-foreground">
            {presentCount} de {rows.length}
          </span>
        </div>
        <p className="m-0 border-b px-4 py-1.5 text-xs text-muted-foreground md:hidden">
          Arraste o nome: para a direita, presente (mais longe, –); para a esquerda, falta (mais longe, FJ).
        </p>
        <ul className="m-0 list-none p-0">
          {rows.map((row) => {
            const choice = chosen.get(row.associateId) ?? null;
            const was = saved.get(row.associateId) ?? null;
            // ao lado do nome: a marca escolhida, ou a guardada que fica (sem escolha, um OK guardado vira F)
            const shown = choice ? (choice === "ok" ? null : choice) : was && was !== "ok" ? was : null;
            return (
              <SwipeRow
                key={row.associateId}
                onMark={(mark) => choose(row.associateId, mark)}
                className={cn(choice === "ok" && "bg-success-soft")}
              >
                <label
                  htmlFor={idOf(row.associateId)}
                  className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 pr-4 pl-4 active:bg-muted md:cursor-default md:pr-3 md:active:bg-transparent"
                >
                  <Checkbox
                    id={idOf(row.associateId)}
                    checked={choice === "ok"}
                    onCheckedChange={(value) => choose(row.associateId, value ? "ok" : null)}
                    className="size-5 md:hidden"
                  />
                  <span className="min-w-0 flex-1 text-base">{row.name}</span>
                  {shown && (
                    <span
                      // a marca "pula" quando muda (arrastar): `key` recria o elemento e roda a animação de novo
                      key={shown}
                      title={MARK_INFO[shown].label}
                      className={cn(
                        "geas-mark-pop shrink-0 text-xs font-semibold",
                        MARK_INFO[shown].tone,
                        shown !== "averiguar" && "md:hidden",
                      )}
                    >
                      {MARK_INFO[shown].short}
                    </span>
                  )}
                </label>
                <ToggleGroup
                  variant="outline"
                  size="lg"
                  spacing={0}
                  aria-label={`Marca de ${row.name}`}
                  value={choice ? [choice] : []}
                  onValueChange={(next) => choose(row.associateId, (next[0] as RollCallMark | undefined) ?? null)}
                  className="mr-3 hidden shrink-0 md:flex"
                >
                  {MARK_BUTTONS.map(({ mark, pressed }) => (
                    <ToggleGroupItem
                      key={mark}
                      value={mark}
                      aria-label={MARK_INFO[mark].label}
                      title={MARK_INFO[mark].label}
                      className={cn("min-w-10 font-semibold", pressed)}
                    >
                      {MARK_INFO[mark].short}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </SwipeRow>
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
              : `Salvar · ${tally(presentCount, absentCount, justifiedCount)}`}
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

/** O que aparece atrás da linha durante o arrasto, para cada marca: ícone, sigla, nome e cor cheia. */
const SWIPE_ZONES: Record<SwipeMark, { icon: typeof IconCheck; label: string; fill: string }> = {
  ok: { icon: IconCheck, label: "Presente", fill: "bg-success text-success-foreground" },
  na: { icon: IconMinus, label: "Não estava", fill: "bg-muted-foreground text-background" },
  f: { icon: IconX, label: "Falta", fill: "bg-destructive text-destructive-foreground" },
  fj: { icon: IconX, label: "Falta justificada", fill: "bg-warning text-success-foreground" },
};

/** Folga (px) antes de decidir se o dedo rola a lista ou arrasta a linha. */
const SLOP = 10;
/** Telas a partir desta largura mostram os botões e não arrastam (o mesmo `md` das classes). */
const WIDE = "(min-width: 48rem)";

type Drag = { side: "right" | "left"; zone: SwipeMark | null };
type Gesture = { id: number; x: number; y: number; width: number; locked: boolean; dx: number; t: number; v: number };

/**
 * Linha da chamada que se arrasta para os lados, como nos apps de celular: o nome acompanha o dedo, atrás aparece a
 * marca (cinza até o limite curto, depois na cor da marca, que troca ao passar do longo, com vibração curta onde
 * houver), passa a resistir no fim e, ao soltar, volta com uma mola leve. Um piparote rápido também marca. A rolagem
 * vertical continua com o navegador (`touch-action: pan-y`); o toque sem arrasto segue para a caixa. Só nas telas
 * estreitas: nas grandes os botões fazem o mesmo.
 */
function SwipeRow({
  onMark,
  className,
  children,
}: {
  onMark: (mark: SwipeMark) => void;
  className?: string;
  children: ReactNode;
}) {
  const content = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const zoneRef = useRef<SwipeMark | null>(null);
  const suppressUntil = useRef(0);
  const [drag, setDrag] = useState<Drag | null>(null);

  const release = (commit: boolean) => {
    const g = gesture.current;
    gesture.current = null;
    const el = content.current;
    if (!g?.locked || !el) return;
    // o clique que o navegador dispara ao soltar não pode marcar/desmarcar a caixa
    suppressUntil.current = performance.now() + 400;
    // dedo parado antes de soltar: sem piparote
    const velocity = performance.now() - g.t > 100 ? 0 : g.v;
    const mark = commit ? swipeRelease(g.dx, velocity, g.width) : null;
    if (mark) {
      onMark(mark);
      navigator.vibrate?.(12);
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // volta com uma mola leve (passa um pouco do zero e assenta), como as listas dos apps
    el.style.transition = reduced ? "transform 120ms ease-out" : "transform 420ms cubic-bezier(0.25, 1.25, 0.4, 1)";
    el.style.transform = "translate3d(0, 0, 0)";
    const done = () => {
      el.removeEventListener("transitionend", done);
      el.style.transition = "";
      el.style.transform = "";
      zoneRef.current = null;
      setDrag(null);
    };
    el.addEventListener("transitionend", done);
    window.setTimeout(done, 500);
  };

  return (
    <li
      className="relative touch-pan-y overflow-hidden border-t first:border-t-0"
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0 || window.matchMedia(WIDE).matches) return;
        gesture.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          width: event.currentTarget.clientWidth,
          locked: false,
          dx: 0,
          t: performance.now(),
          v: 0,
        };
      }}
      onPointerMove={(event) => {
        const g = gesture.current;
        if (!g || g.id !== event.pointerId) return;
        let dx = event.clientX - g.x;
        const dy = event.clientY - g.y;
        if (!g.locked) {
          // rolando a lista: o gesto é do navegador
          if (Math.abs(dy) > SLOP && Math.abs(dy) >= Math.abs(dx)) {
            gesture.current = null;
            return;
          }
          if (Math.abs(dx) < SLOP || Math.abs(dx) < Math.abs(dy) * 1.2) return;
          g.locked = true;
          // começa do ponto em que o arrasto foi reconhecido: a linha não dá um salto da folga
          g.x += Math.sign(dx) * SLOP;
          dx = event.clientX - g.x;
          event.currentTarget.setPointerCapture(event.pointerId);
          if (content.current) content.current.style.transition = "";
        }
        const now = performance.now();
        const dt = now - g.t;
        if (dt > 0) g.v = 0.8 * ((dx - g.dx) / dt) + 0.2 * g.v;
        g.dx = dx;
        g.t = now;
        if (content.current) content.current.style.transform = `translate3d(${swipeOffset(dx, g.width)}px, 0, 0)`;
        const zone = swipeZone(dx, g.width);
        const side = dx >= 0 ? "right" : "left";
        // antes do limite, a marca do lado cresce e aparece com o arrasto
        if (icon.current) {
          const progress = zone ? 1 : Math.min(1, Math.abs(dx) / swipeThresholds(g.width).short);
          icon.current.style.opacity = String(zone ? 1 : 0.35 + 0.65 * progress);
          icon.current.style.scale = String(zone ? 1 : 0.6 + 0.4 * progress);
        }
        if (zone !== zoneRef.current) {
          if (zone) navigator.vibrate?.(8);
          zoneRef.current = zone;
        }
        setDrag((prev) => (prev?.side === side && prev.zone === zone ? prev : { side, zone }));
      }}
      onPointerUp={() => release(true)}
      onPointerCancel={() => release(false)}
      onClickCapture={(event) => {
        if (performance.now() < suppressUntil.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      {drag && <SwipeBackdrop drag={drag} iconRef={icon} />}
      <div ref={content} className={cn("relative flex items-center bg-card will-change-transform", className)}>
        {children}
      </div>
    </li>
  );
}

function SwipeBackdrop({ drag, iconRef }: { drag: Drag; iconRef: Ref<HTMLSpanElement> }) {
  // antes do limite curto: a marca comum do lado, em cinza
  const mark = drag.zone ?? (drag.side === "right" ? "ok" : "f");
  const { icon: Icon, label, fill } = SWIPE_ZONES[mark];
  return (
    <div
      aria-hidden
      className={cn(
        "absolute inset-0 flex items-center px-5 transition-colors duration-150",
        drag.side === "right" ? "justify-start" : "justify-end",
        drag.zone ? fill : "bg-muted text-muted-foreground",
      )}
    >
      <span ref={iconRef} className="flex items-center gap-2 transition-[scale,opacity] duration-100">
        {/* `key`: ao trocar de marca o ícone "pula" de novo */}
        <span key={mark} className={cn("flex items-center gap-2", drag.zone && "geas-mark-pop")}>
          <Icon className="size-5" stroke={2.5} />
          <span className="text-sm font-semibold">
            {MARK_INFO[mark].short}
            <span className="ml-1.5 font-normal">{label}</span>
          </span>
        </span>
      </span>
    </div>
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
