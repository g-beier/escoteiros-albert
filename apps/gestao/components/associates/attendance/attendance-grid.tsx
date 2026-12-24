"use client";

import { SessionEventEditor } from "./session-event-editor";
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { DragHandle, useTreeDrag } from "@geas/ui/components/tree-drag";
import {
  IconAlertTriangle,
  IconCalendarPlus,
  IconCalendarShare,
  IconChevronDown,
  IconEraser,
  IconMessage,
  IconLink,
  IconPencil,
  IconTrash,
} from "@tabler/icons-react";
import type { AbsenceCount } from "@/lib/associates/attendance-alerts";
import { AbsenceFlag } from "./absence-flag";
import { ForecastAnswer, ForecastButtons } from "./forecast-answer";
import { MarkButtons } from "./mark-buttons";
import { MarkNote } from "./mark-note";
import { SlidingPill } from "./sliding-pill";
import { useGlide, useHeldKey } from "./use-grid-motion";
import { SessionDateDialog } from "./session-date-dialog";
import { confirmRemoveSession, removeSessionLabel } from "./session-remove";
import type { SaveForecast } from "./use-forecast-answers";
import { useFitHeight } from "@/components/shell/use-fit-height";
import { ColumnResizer } from "@/components/shell/column-resizer";
import { NAME_WIDTH } from "@/lib/column-width";
import { cn } from "@geas/ui/lib/utils";
import { DelegatedContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import {
  deleteSession,
  moveSession,
  saveSession,
  setAdultMarks,
  setAdultNote,
  setReview,
  setSectionOff,
  setYouthMarks,
} from "@/app/(associados)/associados/frequencia/actions";
import {
  ADULT_KEYS,
  ADULT_MARKS,
  MARK_LABELS,
  MARK_TEXT,
  MONTH_LONG,
  MONTH_SHORT,
  YOUTH_KEYS,
  YOUTH_MARKS,
  dayOf,
  longDay,
  monthOf,
  attendanceTotals,
  blockTotals,
  type AttendanceTotals,
  type AdultMark,
  type AnyMark,
  type YouthMark,
} from "@/lib/associates/attendance";
import type { ForecastMark } from "@/lib/server/associates/attendance-forecast";
import {
  absenceCounts,
  COLLAPSED_SECTIONS_COOKIE,
  type GridCell,
  type GridColumn,
  type GridGroup,
  type GridKind,
  type GridRow,
} from "@/lib/associates/attendance-grid";

// Grade de frequência: como uma planilha. Clique, arraste ou Shift+setas seleciona; uma letra marca a seleção
// (jovens: O/P presente, F falta, J falta justificada, ? averiguar, - não estava; adultos: S, N, -), Delete limpa.
// Com uma célula só, a marca desce para a pessoa de baixo (o lançamento é por data). A barra acima da grade diz o
// que está selecionado e reúne as ações da seleção. Grava na hora; erro desfaz e avisa.

type Pos = { r: number; c: number };

const CHANGE_DATE = "Mudar a data…";

export type ForecastMode = {
  ownId: string | null;
  canAdmin: boolean;
  today: string;
  revisions: Record<string, number>;
};

type ForecastControl = ForecastMode & { save: SaveForecast; status: string };

/** Por que a célula não aceita resposta (texto da barra), ou `null` quando aceita. */
function forecastBlock(mode: ForecastMode, row: GridRow, column: GridColumn): string | null {
  if (!mode.canAdmin && row.associateId !== mode.ownId)
    return mode.ownId ? "você responde só a sua coluna" : "só consulta";
  if (!column.day) return "aguarde a definição da data para responder";
  if (!mode.canAdmin && column.day < mode.today) return "atividade encerrada, só consulta";
  return null;
}
const canForecast = (mode: ForecastMode, row: GridRow, column: GridColumn) => !forecastBlock(mode, row, column);

type CellState = { mark: AnyMark | null; review: boolean; note?: string | null };
type FlatRow = { row: GridRow; group: GridGroup; groupIndex: number; firstOfGroup: boolean };

const MARK_TONE: Record<AnyMark, string> = {
  ok: "text-success",
  sim: "text-success",
  f: "text-destructive",
  nao: "text-destructive",
  fj: "text-warning",
  averiguar: "bg-caution-soft text-caution",
  na: "text-muted-foreground",
};

/** Cor do símbolo sem o fundo da célula (menu de contexto, legenda em texto). */
const MARK_TEXT_TONE: Record<AnyMark, string> = { ...MARK_TONE, averiguar: "text-caution" };

const forecastMarkLabel = (mark: AnyMark) => (mark === "sim" ? "Vai participar" : "Não vai participar");

/** Primeira tecla que marca (O, F, J, ?, -; S, N): mostrada no menu para ensinar o atalho. */
function shortcutOf(kind: GridKind, mark: AnyMark): string {
  const keys: Record<string, AnyMark> = kind === "jovens" ? YOUTH_KEYS : ADULT_KEYS;
  return (Object.keys(keys).find((key) => keys[key] === mark) ?? "").toUpperCase();
}

/** Item de marca no menu: símbolo centrado numa coluna fixa, o nome e a tecla à direita. */
const OFF_SWATCH = (
  <span className="mx-auto block h-3.5 w-5 rounded-sm bg-[repeating-linear-gradient(135deg,var(--color-border)_0_2px,transparent_2px_5px)]" />
);

function MenuMark({ symbol, text, shortcut = "" }: { symbol: React.ReactNode; text: string; shortcut?: string }) {
  return (
    <span className="flex w-full items-center gap-2">
      <span className="w-8 shrink-0 text-center font-semibold" aria-hidden>
        {symbol}
      </span>
      <span className="flex-1">{text}</span>
      {shortcut && (
        <kbd className="ml-4 font-sans text-[11px] text-muted-foreground" aria-hidden>
          {shortcut}
        </kbd>
      )}
    </span>
  );
}

const initState = (groups: GridGroup[]): CellState[][] =>
  groups.flatMap((g) =>
    g.rows.map((row) => row.cells.map((cell) => ({ mark: cell.mark, review: cell.review, note: cell.note }))),
  );

export function AttendanceGrid({
  kind,
  columns,
  groups,
  canEdit,
  caption,
  highlightBelow = null,
  nameWidth = NAME_WIDTH.default,
  collapsedInit = [],
  specials,
  forecast,
  editableEventSessions,
  canChangeDates = false,
}: {
  kind: GridKind;
  columns: GridColumn[];
  groups: GridGroup[];
  canEdit: boolean;
  caption: string;
  /** Adultos: percentual de presença abaixo do qual o nome fica em destaque (Configurações › Frequência). */
  highlightBelow?: number | null;
  /** Jovens: largura da coluna de nomes (cookie, ajustável pela alça do cabeçalho). */
  nameWidth?: number;
  /** Jovens: seções recolhidas (cookie do aparelho, `COLLAPSED_SECTIONS_COOKIE`). */
  collapsedInit?: string[];
  /** Avisos que filtram (para revisar, com alerta de faltas), na barra de cima da grade. */
  specials?: React.ReactNode;
  forecast?: ForecastControl;
  /** Lançamentos cujo evento este acesso pode alterar no Ações. */
  editableEventSessions?: string[];
  /** Adultos: muda a data de lançamentos avulsos (Editor do Associados). */
  canChangeDates?: boolean;
}) {
  const flat = useMemo<FlatRow[]>(
    () =>
      groups.flatMap((group, groupIndex) =>
        group.rows.map((row, i) => ({ row, group, groupIndex, firstOfGroup: i === 0 })),
      ),
    [groups],
  );
  // Jovens: a faixa da seção abre e recolhe as linhas dela (accordion), lembrado no aparelho.
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set(collapsedInit));
  const toggleGroup = useCallback((key: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      document.cookie = `${COLLAPSED_SECTIONS_COOKIE}=${[...next].join(",")}; path=/associados; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);
  const hiddenRow = (r: number) => kind === "jovens" && collapsed.has(flat[r]?.group.key ?? "");
  const [activeState, setActive] = useState<Pos | null>(() => {
    const own = forecast ? flat.findIndex(({ row }) => row.associateId === forecast.ownId) : -1;
    // previsão: começa na próxima atividade que ainda espera a resposta da própria pessoa
    const waiting =
      forecast && own >= 0
        ? columns.findIndex((column, c) => {
            const cell = flat[own].row.cells[c];
            return !column.past && canForecast(forecast, flat[own].row, column) && (!cell.mark || cell.review);
          })
        : -1;
    return flat.length ? { r: Math.max(0, own), c: waiting >= 0 ? waiting : todayColumn(columns) } : null;
  });
  const [anchorState, setAnchor] = useState<Pos | null>(activeState);
  // a seleção sempre dentro da grade (lançamento excluído, período menor, seção oculta)
  const rowCount = flat.length;
  const colCount = columns.length;
  const active = useMemo(() => fitPos(activeState, rowCount, colCount), [activeState, rowCount, colCount]);
  const anchor = useMemo(() => fitPos(anchorState, rowCount, colCount), [anchorState, rowCount, colCount]);
  // estado local das marcas; volta ao do servidor quando a página é revalidada (lançamentos, sem atividade)
  const [stored, setState] = useState(() => initState(groups));
  const [source, setSource] = useState(groups);
  const [sourceColumns, setSourceColumns] = useState(columns);
  let state = stored;
  if (source !== groups) {
    // já neste render: o estado antigo tem outro tamanho
    state = initState(groups);
    setSource(groups);
    setSourceColumns(columns);
    setState(state);
    // a data de um lançamento mudou, ou outro entrou antes: a seleção segue o lançamento, nunca passa para o vizinho
    const movedTo = (c: number) => {
      const next = columns.findIndex((column) => column.key === sourceColumns[c]?.key);
      return next < 0 ? c : next;
    };
    if (kind === "adultos" && activeState && movedTo(activeState.c) !== activeState.c) {
      const c = movedTo(activeState.c);
      setActive({ r: activeState.r, c });
      setAnchor({ r: anchorState?.r ?? activeState.r, c });
    }
    if (forecast && activeState) {
      // busca e filtros mudam as colunas: a seleção segue a pessoa, nunca passa sozinha para a vizinha
      const id = source.flatMap((group) => group.rows)[activeState.r]?.associateId;
      const r = Math.max(
        0,
        flat.findIndex(({ row }) => row.associateId === id),
      );
      if (r !== activeState.r) {
        const c = movedTo(activeState.c);
        setActive({ r, c });
        setAnchor({ r, c });
      }
    }
  }
  // Alerta de faltas recalculado das marcas na tela: acompanha cada marca sem ir ao servidor.
  const absences = useMemo(() => {
    const map = new Map<string, string>();
    if (kind !== "jovens") return map;
    const counts = absenceCounts(
      columns,
      flat.map((f) => f.row),
      (r, c) => state[r][c].mark,
    );
    for (const [id, count] of counts) map.set(id, encodeAbsence(count));
    return map;
  }, [kind, columns, flat, state]);
  const stateRef = useRef(state);
  useLayoutEffect(() => {
    stateRef.current = state;
  }, [state]);

  const [pending, setPending] = useState(0);
  const [saved, setSaved] = useState(false);
  const dragging = useRef(false);
  // onde o mouse ou o dedo apertou: a barra acima da grade muda de altura com a seleção e pode empurrar a grade, e a célula
  // que passa para baixo do ponteiro parado não é um arrasto
  const press = useRef<{ x: number; y: number } | null>(null);
  const pointerType = useRef("mouse");
  const [changingDate, setChangingDate] = useState<GridColumn | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const gridId = useId();
  const noteTriggerId = `${gridId}-answer`;
  // uma rolagem só: a grade cabe na tela, senão a página rola e a grade mostra tudo
  useFitHeight(gridRef);

  const rect = useMemo(() => {
    if (!active || !anchor) return null;
    return {
      r0: Math.min(active.r, anchor.r),
      r1: Math.max(active.r, anchor.r),
      c0: Math.min(active.c, anchor.c),
      c1: Math.max(active.c, anchor.c),
    };
  }, [active, anchor]);
  const single = !!rect && rect.r0 === rect.r1 && rect.c0 === rect.c1;

  // rola até a célula ativa (as margens de rolagem das células descontam o cabeçalho e o nome fixos)
  // pelo teclado, desliza e já deixa à vista a próxima célula na mesma direção; pelo mouse, só o necessário
  const glide = useGlide(gridRef);
  const shownPos = useRef<Pos | null>(null);
  const byKeyboard = useRef(false);
  useLayoutEffect(() => {
    if (!active) return;
    const from = shownPos.current;
    shownPos.current = active;
    const cellAt = (r: number, c: number) =>
      gridRef.current?.querySelector<HTMLElement>(`[data-cell="${r}:${c}"]`) ?? null;
    const ahead =
      byKeyboard.current && from
        ? cellAt(active.r + Math.sign(active.r - from.r), active.c + Math.sign(active.c - from.c))
        : null;
    glide([ahead, cellAt(active.r, active.c)], !byKeyboard.current);
    byKeyboard.current = false;
  }, [active, glide]);

  // abre no mês atual
  useEffect(() => {
    let c = todayColumn(columns);
    while (c > 0 && !columns[c].firstOfDay) c--;
    gridRef.current
      ?.querySelector<HTMLElement>(`[data-head="${c}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // previsão: quem responde a própria coluna já chega com o teclado na grade (no toque, nada muda)
  useEffect(() => {
    if (!forecast?.ownId || !window.matchMedia("(pointer: fine)").matches) return;
    if (document.activeElement === document.body) gridRef.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const track = useCallback(async (work: () => Promise<{ error?: string }>, revert: () => void) => {
    setPending((n) => n + 1);
    setSaved(false);
    try {
      const result = await work();
      if (result.error) {
        revert();
        toast.error(result.error);
      } else setSaved(true);
    } catch {
      revert();
      toast.error("Não foi possível salvar. Confira a conexão e tente de novo.");
    } finally {
      setPending((n) => n - 1);
    }
  }, []);

  /** Células da seleção que aceitam marca (não as de sábado sem atividade). */
  const selectedCells = useCallback(() => {
    if (!rect) return [];
    const list: { r: number; c: number }[] = [];
    for (let r = rect.r0; r <= rect.r1; r++) {
      if (kind === "jovens" && collapsed.has(flat[r]?.group.key ?? "")) continue; // seção recolhida: fica de fora
      for (let c = rect.c0; c <= rect.c1; c++)
        if (!columns[c]?.locked && !flat[r]?.row.cells[c]?.off) list.push({ r, c });
    }
    return list;
  }, [rect, flat, kind, collapsed, columns]);

  const refsOf = useCallback(
    (cells: Pos[]) =>
      kind === "jovens"
        ? {
            youth: cells.map(({ r, c }) => ({
              associate_id: flat[r].row.associateId,
              section_id: flat[r].row.cells[c].sectionId!,
              day: columns[c].day,
            })),
            adult: [],
          }
        : {
            youth: [],
            adult: cells.map(({ r, c }) => ({ session_id: columns[c].key, associate_id: flat[r].row.associateId })),
          },
    [kind, flat, columns],
  );

  /** Mesma marca em várias células: atualiza na hora e grava; erro volta ao que era. */
  const applyMark = useCallback(
    (cells: Pos[], mark: AnyMark | null) => {
      const before = stateRef.current;
      const changed = cells.filter(({ r, c }) => before[r][c].mark !== mark);
      if (!changed.length) return;
      const next = [...before];
      for (const { r, c } of changed) {
        if (next[r] === before[r]) next[r] = [...before[r]];
        next[r][c] = mark ? { ...next[r][c], mark } : { mark: null, review: false, note: null };
      }
      stateRef.current = next;
      setState(next);
      const refs = refsOf(changed);
      void track(
        () =>
          kind === "jovens"
            ? setYouthMarks(refs.youth, mark as YouthMark | null)
            : setAdultMarks(refs.adult, mark as AdultMark | null),
        () =>
          setState((current) => {
            const reverted = [...current];
            for (const { r, c } of changed) {
              reverted[r] = [...reverted[r]];
              reverted[r][c] = before[r][c];
            }
            return reverted;
          }),
      );
    },
    [kind, refsOf, track],
  );

  const applyReview = useCallback(
    (cells: Pos[], review: boolean) => {
      const before = stateRef.current;
      const changed = cells.filter(({ r, c }) => before[r][c].mark && before[r][c].review !== review);
      if (!changed.length) return;
      const next = [...before];
      for (const { r, c } of changed) {
        if (next[r] === before[r]) next[r] = [...before[r]];
        next[r][c] = { ...next[r][c], review };
      }
      stateRef.current = next;
      setState(next);
      const refs = refsOf(changed);
      void track(
        () => setReview(refs.youth, refs.adult, review ? "para_revisar" : "revisado"),
        () =>
          setState((current) => {
            const reverted = [...current];
            for (const { r, c } of changed) {
              reverted[r] = [...reverted[r]];
              reverted[r][c] = before[r][c];
            }
            return reverted;
          }),
      );
    },
    [refsOf, track],
  );

  /** Adultos: marca e observação de uma célula; o erro fica no popover, com o texto digitado. */
  const applyNote = async ({ r, c }: Pos, mark: AdultMark, text: string) => {
    const note = text.trim() || null;
    let result: { error?: string };
    setPending((n) => n + 1);
    setSaved(false);
    try {
      result = await setAdultNote({ session_id: columns[c].key, associate_id: flat[r].row.associateId }, mark, note);
    } catch {
      result = { error: "Não foi possível salvar. Confira a conexão e tente de novo." };
    }
    setPending((n) => n - 1);
    if (!result.error) {
      setSaved(true);
      setState((cells) =>
        cells.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? { ...cell, mark, note } : cell)) : row)),
      );
    }
    return result;
  };

  /** A linha visível mais perto de `r` na direção `dir` (pula seções recolhidas); sem nenhuma, `null`. */
  const visibleFrom = (r: number, dir: 1 | -1) => {
    let x = r;
    while (x >= 0 && x < flat.length && hiddenRow(x)) x += dir;
    return x >= 0 && x < flat.length ? x : null;
  };
  const move = (to: Pos, extend: boolean) => {
    const r = Math.max(0, Math.min(flat.length - 1, to.r));
    const dir = to.r < (active?.r ?? 0) ? -1 : 1;
    const next = {
      r: visibleFrom(r, dir) ?? visibleFrom(r, dir === 1 ? -1 : 1) ?? active?.r ?? 0,
      c: Math.max(0, Math.min(columns.length - 1, to.c)),
    };
    // na borda nada muda: sem render à toa com a tecla segurada
    if (next.r === active?.r && next.c === active.c && (extend || single)) return;
    byKeyboard.current = true;
    setActive(next);
    if (!extend) setAnchor(next);
  };

  const keys: Record<string, AnyMark> = kind === "jovens" ? YOUTH_KEYS : ADULT_KEYS;

  /** Próxima atividade que a mesma pessoa pode responder; na última, fica onde está. */
  function advanceForecast(pos: Pos) {
    if (!forecast) return;
    const c = columns.findIndex((column, index) => index > pos.c && canForecast(forecast, flat[pos.r].row, column));
    if (c < 0) return;
    byKeyboard.current = true;
    setActive({ r: pos.r, c });
    setAnchor({ r: pos.r, c });
  }

  const forecastCells = (cells: Pos[]) =>
    forecast ? cells.filter(({ r, c }) => flat[r] && canForecast(forecast, flat[r].row, columns[c])) : [];

  /** Grava a resposta (ou limpa, `null`) nas células que a pessoa pode responder; aparece na hora. */
  function applyForecast(cells: Pos[], mark: ForecastMark | null, options?: Parameters<SaveForecast>[2]) {
    const allowed = forecastCells(cells);
    if (!forecast || !allowed.length) return Promise.resolve({});
    return forecast.save(
      allowed.map(({ r, c }) => ({
        sessionId: columns[c].key,
        associateId: flat[r].row.associateId,
        dateRevision: forecast.revisions[columns[c].key],
      })),
      mark,
      options,
    );
  }
  const openNote = () => document.getElementById(noteTriggerId)?.click();

  /** Para onde a tecla leva a partir da célula ativa. */
  const stepOf = (key: string, jump: boolean, shift: boolean): Pos | undefined => {
    if (!active) return undefined;
    const { r, c } = active;
    // jovens: pessoas nas linhas, sábados nas colunas; adultos: lançamentos nas linhas, pessoas nas colunas
    const step: Record<string, Pos> =
      kind === "jovens"
        ? {
            ArrowUp: { r: jump ? 0 : r - 1, c },
            ArrowDown: { r: jump ? flat.length - 1 : r + 1, c },
            ArrowLeft: { r, c: jump ? 0 : c - 1 },
            ArrowRight: { r, c: jump ? columns.length - 1 : c + 1 },
            Home: { r, c: 0 },
            End: { r, c: columns.length - 1 },
            Enter: { r: shift ? r - 1 : r + 1, c },
          }
        : {
            ArrowUp: { r, c: jump ? 0 : c - 1 },
            ArrowDown: { r, c: jump ? columns.length - 1 : c + 1 },
            ArrowLeft: { r: jump ? 0 : r - 1, c },
            ArrowRight: { r: jump ? flat.length - 1 : r + 1, c },
            Home: { r: 0, c },
            End: { r: flat.length - 1, c },
            Enter: { r, c: shift ? c - 1 : c + 1 },
          };
    return step[key];
  };
  const hold = useHeldKey((key, shift) => {
    const to = stepOf(key, false, shift);
    if (to) move(to, shift);
  });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!event.repeat) hold.stop();
    if (!active || (event.target as HTMLElement).closest("input, textarea, button, [role=menu]")) return;
    const { r, c } = active;
    const jump = event.ctrlKey || event.metaKey;
    if (
      // adultos (frequência e previsão): Enter abre a observação; nos jovens, desce
      kind === "adultos" &&
      single &&
      !jump &&
      !event.altKey &&
      !event.shiftKey &&
      (event.key === "Enter" || event.key === "F2" || event.key === " ") &&
      (forecast ? canForecast(forecast, flat[r].row, columns[c]) : canEdit && !columns[c].locked)
    ) {
      event.preventDefault();
      if (!event.repeat) openNote();
      return;
    }
    const to = stepOf(event.key, jump, event.shiftKey);
    if (to) {
      event.preventDefault();
      if (event.repeat && !jump && event.key.startsWith("Arrow")) hold.start(event.key, event.shiftKey);
      else move(to, event.shiftKey && event.key !== "Enter");
      return;
    }
    if (event.key === "Escape") {
      setAnchor(active);
      return;
    }
    if (!canEdit || jump || event.altKey) return;
    const mark = keys[event.key.toLowerCase()];
    if (forecast) {
      const erase = event.key === "Delete" || event.key === "Backspace";
      if (mark !== "sim" && mark !== "nao" && !erase) return;
      event.preventDefault();
      const cells = forecastCells(selectedCells());
      if (event.repeat || !cells.length) return;
      void applyForecast(cells, erase ? null : (mark as ForecastMark));
      if (single && !erase) advanceForecast(active);
      return;
    }
    const clear = event.key === "Delete" || event.key === "Backspace";
    if (!mark && !clear) return;
    event.preventDefault();
    const cells = selectedCells();
    applyMark(cells, clear ? null : mark);
    if (rect && rect.r0 === rect.r1 && rect.c0 === rect.c1 && !clear) move({ r: r + 1, c }, false);
  };

  const posOf = (target: EventTarget | null): Pos | null => {
    const el = (target as HTMLElement | null)?.closest<HTMLElement>("[data-cell]");
    // "s:<c>" = data de um lançamento de adultos (só o menu de contexto)
    if (!el || el.dataset.cell!.startsWith("s:")) return null;
    const [r, c] = el.dataset.cell!.split(":").map(Number);
    return { r, c };
  };

  const onMouseDown = (event: MouseEvent) => {
    if (event.button !== 0) return;
    const pos = posOf(event.target);
    if (!pos) return;
    event.preventDefault();
    gridRef.current?.focus({ preventScroll: true });
    press.current = { x: event.clientX, y: event.clientY };
    // com o dedo, arrastar rola a grade; só o mouse (ou a caneta) estende a seleção
    dragging.current = pointerType.current !== "touch";
    setActive(pos);
    if (!event.shiftKey || !anchor) setAnchor(pos);
  };
  const onMouseOver = (event: MouseEvent) => {
    if (!dragging.current) return;
    if (press.current?.x === event.clientX && press.current.y === event.clientY) return;
    const pos = posOf(event.target);
    if (pos) setActive(pos);
  };
  useEffect(() => {
    const stop = () => (dragging.current = false);
    window.addEventListener("mouseup", stop);
    return () => window.removeEventListener("mouseup", stop);
  }, []);

  /** Faixa do bloco: seleciona a coluna inteira daquele bloco. */
  const selectBlockColumn = (groupIndex: number, c: number) => {
    const r0 = flat.findIndex((f) => f.groupIndex === groupIndex);
    if (r0 < 0) return;
    if (collapsed.has(groups[groupIndex].key)) toggleGroup(groups[groupIndex].key);
    const r1 = r0 + groups[groupIndex].rows.length - 1;
    gridRef.current?.focus({ preventScroll: true });
    setAnchor({ r: r1, c });
    setActive({ r: r0, c });
  };
  /** Cabeçalho da data (ou o rótulo): seleciona as colunas em todos os blocos. */
  const selectColumns = (c0: number, c1: number) => {
    if (!flat.length) return;
    gridRef.current?.focus({ preventScroll: true });
    // previsão: quem responde só por si vai para a própria célula daquela data
    const own = forecast && !forecast.canAdmin ? flat.findIndex(({ row }) => row.associateId === forecast.ownId) : -1;
    if (own >= 0) {
      setAnchor({ r: own, c: c0 });
      setActive({ r: own, c: c0 });
      return;
    }
    setAnchor({ r: flat.length - 1, c: c1 });
    setActive({ r: 0, c: c0 });
  };

  // --- ações da seleção (barra e menu de contexto) ---------------------------------------------------------------
  const selection = selectedCells();
  const reviewable = selection.filter(({ r, c }) => state[r][c].mark);
  // Totalizadores de cada bloco (seção), das marcas na tela: acompanham cada marca digitada.
  const groupTotals = useMemo(
    () =>
      groups.map((_, g) =>
        blockTotals(
          flat.flatMap((f, r) =>
            f.groupIndex === g
              ? [{ marks: state[r].map((cell) => cell.mark), off: f.row.cells.map((cell) => cell.off) }]
              : [],
          ),
        ),
      ),
    [groups, flat, state],
  );
  const allReview = reviewable.length > 0 && reviewable.every(({ r, c }) => state[r][c].review);

  // sábado sem atividade: seleção dentro de um bloco só (jovens)
  const block =
    kind === "jovens" && rect && flat[rect.r0] && flat[rect.r0].groupIndex === flat[rect.r1]?.groupIndex
      ? flat[rect.r0].group
      : null;
  const blockDays = block && rect ? columns.slice(rect.c0, rect.c1 + 1).map((col) => col.day) : [];
  const blockAllOff =
    block && rect
      ? Array.from({ length: rect.c1 - rect.c0 + 1 }, (_, i) =>
          block.rows.every((row) => row.cells[rect.c0 + i].off || row.cells[rect.c0 + i].sectionId !== block.sectionId),
        ).every(Boolean) && block.rows.length > 0
      : false;
  const setOff = (sectionId: string, days: string[], off: boolean) =>
    void track(
      async () => {
        for (const day of days) {
          const result = await setSectionOff(sectionId, day, off);
          if (result.error) return result;
        }
        return {};
      },
      () => undefined,
    );
  const toggleOff = () => {
    if (block?.sectionId) setOff(block.sectionId, blockDays, !blockAllOff);
  };

  // coluna inteira selecionada (clique na data): rótulo, outro lançamento na data, excluir
  const wholeColumn =
    kind === "adultos" && rect && rect.c0 === rect.c1 && rect.r0 === 0 && rect.r1 === flat.length - 1
      ? columns[rect.c0]
      : null;
  const singleColumn = forecast ? null : wholeColumn;

  const noteAction = {
    label: (
      <MenuMark
        symbol={<IconMessage className="mx-auto size-3.5 text-muted-foreground" />}
        text="Observação…"
        shortcut="Enter"
      />
    ),
    // depois de o menu fechar e a célula clicada virar a ativa (o popover fica na barra dela)
    onSelect: () => requestAnimationFrame(openNote),
  };

  const menuFor = (value: string): RowActionGroups => {
    if (value.startsWith("s:")) return sessionMenu(Number(value.slice(2)));
    const [r, c] = value.split(":").map(Number);
    const inside = rect && r >= rect.r0 && r <= rect.r1 && c >= rect.c0 && c <= rect.c1;
    const clicked = flat[r]?.row.cells[c];
    const cells = inside ? selection : clicked?.off ? [] : [{ r, c }];
    if (!inside) {
      setActive({ r, c });
      setAnchor({ r, c });
    }
    if (!canEdit) return [];
    if (forecast) {
      const allowed = forecastCells(inside ? selection : [{ r, c }]);
      if (!allowed.length) return [];
      const answered = allowed.some((p) => state[p.r][p.c].mark);
      return [
        (["sim", "nao"] as const).map((mark) => ({
          label: (
            <MenuMark
              symbol={<span className={MARK_TEXT_TONE[mark]}>{MARK_TEXT[mark]}</span>}
              text={forecastMarkLabel(mark)}
              shortcut={shortcutOf(kind, mark)}
            />
          ),
          onSelect: () => void applyForecast(allowed, mark),
        })),
        [
          answered && {
            label: (
              <MenuMark
                symbol={<IconEraser className="mx-auto size-3.5 text-muted-foreground" />}
                text="Limpar"
                shortcut="Del"
              />
            ),
            onSelect: () => void applyForecast(allowed, null),
          },
        ],
        [allowed.length === 1 && noteAction],
      ];
    }
    if (columns[c]?.locked) return [];
    // sábado sem atividade: o clique direito desfaz (ou marca, com a seleção dentro de um bloco)
    const offLabel = (text: string) => <MenuMark symbol={OFF_SWATCH} text={text} />;
    const dayOff =
      inside && block?.sectionId
        ? { label: offLabel(blockAllOff ? "Teve atividade" : "Sem atividade nesta seção"), onSelect: toggleOff }
        : !inside && kind === "jovens" && clicked?.sectionId
          ? {
              label: offLabel(clicked.off ? "Teve atividade" : "Sem atividade nesta seção"),
              onSelect: () => setOff(clicked.sectionId!, [columns[c].day], !clicked.off),
            }
          : null;
    if (!cells.length) return dayOff ? [[dayOff]] : [];
    const marks = (kind === "jovens" ? YOUTH_MARKS : ADULT_MARKS) as readonly AnyMark[];
    const withMark = cells.filter((p) => state[p.r][p.c].mark);
    const review = withMark.length > 0 && withMark.every((p) => state[p.r][p.c].review);
    return [
      marks.map((mark) => ({
        label: (
          <MenuMark
            symbol={<span className={MARK_TEXT_TONE[mark]}>{MARK_TEXT[mark]}</span>}
            text={MARK_LABELS[mark]}
            shortcut={shortcutOf(kind, mark)}
          />
        ),
        onSelect: () => applyMark(cells, mark),
      })),
      [
        {
          label: (
            <MenuMark
              symbol={<IconEraser className="mx-auto size-3.5 text-muted-foreground" />}
              text="Limpar"
              shortcut="Del"
            />
          ),
          onSelect: () => applyMark(cells, null),
        },
      ],
      [
        kind === "adultos" && cells.length === 1 && noteAction,
        withMark.length > 0 && {
          label: (
            <MenuMark
              symbol={<span className="mx-auto block size-1.5 rounded-full bg-primary" />}
              text={review ? "Marcar revisado" : "Marcar para revisar"}
            />
          ),
          onSelect: () => applyReview(withMark, !review),
        },
      ],
      [dayOff],
    ];
  };

  /** A data do avulso muda aqui; a do vinculado é a do evento, para quem pode alterar o evento no Ações. */
  const canChangeDate = (column: GridColumn) =>
    kind === "adultos" &&
    !!column.day &&
    (column.linked ? !!editableEventSessions?.includes(column.key) : canChangeDates);
  const changeDateAction = (column: GridColumn) =>
    canChangeDate(column) && {
      label: (
        <MenuMark
          symbol={<IconCalendarShare className="mx-auto size-3.5 text-muted-foreground" />}
          text={CHANGE_DATE}
        />
      ),
      onSelect: () => setChangingDate(column),
    };

  /** Clique direito na data de um lançamento de adultos: seleciona o lançamento e oferece as ações de um clique. */
  const sessionMenu = (c: number): RowActionGroups => {
    const column = columns[c];
    if (!column) return [];
    if (forecast || !canEdit) {
      if (canChangeDate(column)) selectColumns(c, c);
      return [[changeDateAction(column)]];
    }
    selectColumns(c, c);
    const marked = column.locked ? [] : flat.flatMap((_, r) => (state[r][c].mark ? [{ r, c }] : []));
    const review = marked.length > 0 && marked.every((p) => state[p.r][p.c].review);
    return [
      [
        marked.length > 0 && {
          label: (
            <MenuMark
              symbol={<span className="mx-auto block size-1.5 rounded-full bg-primary" />}
              text={review ? "Marcar revisado" : "Marcar para revisar"}
            />
          ),
          onSelect: () => applyReview(marked, !review),
        },
      ],
      [
        changeDateAction(column),
        column.day && {
          label: (
            <MenuMark
              symbol={<IconCalendarPlus className="mx-auto size-3.5 text-muted-foreground" />}
              text="Outro lançamento nesta data"
            />
          ),
          onSelect: () => addSessionOn(track, column),
        },
        {
          label: (
            <MenuMark
              symbol={<IconPencil className="mx-auto size-3.5 text-muted-foreground" />}
              text="Editar o nome da atividade"
            />
          ),
          onSelect: () =>
            requestAnimationFrame(() => document.querySelector<HTMLInputElement>("[data-session-label]")?.focus()),
        },
      ],
      [
        {
          label: (
            <MenuMark
              symbol={<IconTrash className="mx-auto size-3.5" />}
              text={`${removeSessionLabel(column.linked)}…`}
            />
          ),
          destructive: true,
          onSelect: () => void confirmDeleteSession(track, column),
        },
      ],
    ];
  };

  const selectedEvent = rect && rect.c0 === rect.c1 ? columns[rect.c0] : undefined;
  const editEvent = selectedEvent && editableEventSessions?.includes(selectedEvent.key);
  const changeableDate = wholeColumn && canChangeDate(wholeColumn) ? wholeColumn : null;
  const busy = pending > 0;
  const status = forecast ? forecast.status : busy ? "Salvando…" : saved ? "Salvo" : "";
  // células que os botões da barra marcam: na previsão, só as que a pessoa pode responder
  const answerable = forecast ? forecastCells(selection) : canEdit ? selection : [];
  // observação: uma célula só (os jovens não têm)
  const noteCell =
    kind === "adultos" && single && active && answerable.length === 1
      ? { row: flat[active.r].row, column: columns[active.c], value: state[active.r][active.c] }
      : null;
  // marca comum às células selecionadas: o botão que aparece apertado
  const firstMark = answerable.length ? state[answerable[0].r][answerable[0].c].mark : null;
  const commonMark = firstMark && answerable.every(({ r, c }) => state[r][c].mark === firstMark) ? firstMark : null;
  // clicar num botão da barra não tira o teclado da grade
  const keepFocus = (event: MouseEvent) => event.preventDefault();
  const markLabel =
    answerable.length === 1
      ? `${flat[answerable[0].r].row.fullName}: ${forecast ? "vai participar?" : "marca"}`
      : `${forecast ? "Resposta" : "Marca"} para ${answerable.length} células`;

  return (
    <div className="flex min-w-0 flex-col">
      <CellBar
        kind={kind}
        flat={flat}
        columns={columns}
        state={state}
        active={active}
        rect={rect}
        status={status}
        canEdit={canEdit}
        forecast={!!forecast}
        forecastCount={answerable.length}
        forecastBlocked={
          forecast && active && flat[active.r] ? forecastBlock(forecast, flat[active.r].row, columns[active.c]) : null
        }
        columnSelected={Boolean(wholeColumn)}
        specials={specials}
        actions={
          // a mesma ordem nas três grades: marcas, observação ou revisão, preencher, atividade
          <>
            {answerable.length > 0 &&
              (forecast ? (
                <ForecastButtons
                  label={markLabel}
                  mark={commonMark === "sim" || commonMark === "nao" ? commonMark : null}
                  review={answerable.some(({ r, c }) => state[r][c].review)}
                  onMark={(mark) => void applyForecast(answerable, mark)}
                  onMouseDown={keepFocus}
                />
              ) : (
                <MarkButtons<AnyMark>
                  label={markLabel}
                  marks={kind === "jovens" ? YOUTH_MARKS : ADULT_MARKS}
                  mark={commonMark}
                  onMark={(mark) => applyMark(answerable, mark)}
                  onMouseDown={keepFocus}
                />
              ))}
            {noteCell &&
              (forecast ? (
                <ForecastAnswer
                  key={`${noteCell.row.associateId}:${noteCell.column.key}:${forecast.revisions[noteCell.column.key]}`}
                  personName={noteCell.row.fullName}
                  own={noteCell.row.associateId === forecast.ownId}
                  session={noteCell.column}
                  current={{ mark: noteCell.value.mark as ForecastMark | null, note: noteCell.value.note }}
                  review={noteCell.value.review}
                  onSave={(mark, note) => applyForecast(answerable, mark, { note, quiet: true })}
                  triggerId={noteTriggerId}
                  returnFocus={gridRef}
                />
              ) : (
                <MarkNote
                  key={`${noteCell.row.associateId}:${noteCell.column.key}`}
                  personName={noteCell.row.fullName}
                  question="Presença"
                  marks={ADULT_MARKS}
                  session={noteCell.column}
                  current={{ mark: noteCell.value.mark as AdultMark | null, note: noteCell.value.note }}
                  placeholder="Ex.: em atividade fora da sede"
                  onSave={(mark, note) => applyNote(answerable[0], mark, note)}
                  triggerId={noteTriggerId}
                  returnFocus={gridRef}
                />
              ))}
            {!forecast && canEdit && reviewable.length > 0 && (
              <Button variant="outline" onMouseDown={keepFocus} onClick={() => applyReview(reviewable, !allReview)}>
                {allReview ? "Marcar revisado" : "Marcar para revisar"}
              </Button>
            )}
            {canEdit && block && (
              <Button variant="outline" onMouseDown={keepFocus} onClick={toggleOff}>
                {blockAllOff ? "Teve atividade" : "Sem atividade"}
              </Button>
            )}
            <SessionTools column={canEdit ? singleColumn : null} track={track}>
              {changeableDate && (
                <Button variant="outline" onClick={() => setChangingDate(changeableDate)}>
                  {CHANGE_DATE}
                </Button>
              )}
              {editEvent && <SessionEventEditor key={selectedEvent.key} sessionId={selectedEvent.key} />}
            </SessionTools>
          </>
        }
      />
      <DelegatedContextMenu
        attr="data-cell"
        groupsFor={menuFor}
        render={
          <div
            ref={gridRef}
            role="grid"
            aria-label={caption}
            aria-multiselectable="true"
            aria-readonly={!canEdit}
            aria-rowcount={forecast ? columns.length + 2 : flat.length}
            aria-activedescendant={forecast && active ? `${gridId}-${active.r}-${active.c}` : undefined}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onBlur={hold.stop}
            onPointerDown={(event: PointerEvent) => {
              pointerType.current = event.pointerType;
            }}
            onMouseDown={onMouseDown}
            onMouseOver={onMouseOver}
            onDoubleClick={
              kind === "adultos"
                ? (event) => {
                    if (posOf(event.target)) openNote();
                  }
                : undefined
            }
            className="scroll-x-reserved w-full max-w-full overflow-auto outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        }
      >
        {kind === "jovens" ? (
          <table
            data-name-width
            style={{ "--name-w": `${nameWidth}px` } as React.CSSProperties}
            className={cn(
              "w-max min-w-0 border-separate border-spacing-0 text-xs select-none",
              "[--grid-strong:color-mix(in_oklab,var(--foreground)_28%,var(--card))] [--grid:color-mix(in_oklab,var(--foreground)_10%,var(--card))]",
            )}
          >
            <colgroup>
              <col />
              {columns.map((col, c) => (
                <col key={col.key} className={single && c === active?.c ? "bg-primary/[0.06]" : undefined} />
              ))}
              <col />
            </colgroup>
            <Head
              columns={columns}
              onSelectColumns={selectColumns}
              activeCol={rect && rect.c0 === rect.c1 ? rect.c0 : -1}
              nameWidth={nameWidth}
            />
            <tbody>
              {flat.map((f, r) => (
                <RowGroup
                  key={f.row.key + f.group.key}
                  f={f}
                  r={r}
                  columns={columns}
                  onBand={selectBlockColumn}
                  totals={groupTotals[f.groupIndex]}
                  collapsed={collapsed.has(f.group.key)}
                  onToggle={toggleGroup}
                >
                  <Row
                    r={r}
                    row={f.row}
                    cells={state[r]}
                    columns={columns}
                    sel={rect && r >= rect.r0 && r <= rect.r1 ? rect.c0 * 10000 + rect.c1 : -1}
                    selEdge={rect ? (r === rect.r0 ? EDGE_TOP : 0) | (r === rect.r1 ? EDGE_BOTTOM : 0) : 0}
                    activeCol={single && active?.r === r ? active.c : -1}
                    canEdit={canEdit}
                    absence={absences.get(f.row.associateId) ?? ""}
                  />
                </RowGroup>
              ))}
            </tbody>
          </table>
        ) : (
          <AdultTable
            flat={flat}
            groups={groups}
            columns={columns}
            state={state}
            rect={rect}
            active={active}
            onSelectSessions={selectColumns}
            onSelectGroup={(groupIndex) => selectBlockColumn(groupIndex, active?.c ?? 0)}
            highlightBelow={highlightBelow}
            busy={busy}
            forecast={forecast}
            gridId={gridId}
            onMoveSession={
              canEdit && !forecast
                ? (id, target, place) =>
                    void track(
                      () => moveSession(id, target, place),
                      () => undefined,
                    )
                : undefined
            }
          />
        )}
      </DelegatedContextMenu>
      <Legend kind={kind} forecast={!!forecast} canEdit={canEdit} />
      {changingDate && (
        <SessionDateDialog
          session={{ ...changingDate, date: columnDateLabel(changingDate) }}
          onClose={() => setChangingDate(null)}
        />
      )}
    </div>
  );
}

const encodeAbsence = (a: AbsenceCount) => `${a.kind}|${a.streak}|${a.absences}|${a.lastDay}`;
function decodeAbsence(text: string): AbsenceCount {
  const [kind, streak, absences, lastDay] = text.split("|");
  return { kind: kind as AbsenceCount["kind"], streak: Number(streak), absences: Number(absences), lastDay };
}

function fitPos(pos: Pos | null, rows: number, cols: number): Pos | null {
  if (!pos || !rows || !cols) return null;
  return pos.r < rows && pos.c < cols ? pos : { r: Math.min(pos.r, rows - 1), c: Math.min(pos.c, cols - 1) };
}

/** Coluna de hoje (ou a primeira depois); no fim do ano, a última. */
function todayColumn(columns: GridColumn[]) {
  const i = columns.findIndex((c) => !c.past && !c.provisionalPast);
  return i < 0 ? Math.max(0, columns.length - 1) : i;
}

const NAME_W = "w-(--name-w) min-w-(--name-w) max-w-(--name-w)";
const YOUTH_COL = "w-10 min-w-10 max-w-10";
/** Coluna dos totalizadores, presa à direita: fica à vista enquanto a grade rola pelos sábados. */
const TOTALS_CELL = "sticky right-0 z-10 w-36 max-w-36 min-w-36 border-0 px-1 py-0";

/** Três valores lado a lado, nas mesmas larguras do cabeçalho (Ativ. | Pres. | %). */
function TotalsLine({ values, className }: { values: [React.ReactNode, string?][]; className?: string }) {
  return (
    <span className={cn("grid grid-cols-[2.5rem_1fr_2.75rem] items-center text-center", className)}>
      {values.map(([value, title], i) => (
        <span key={i} title={title} className="truncate">
          {value}
        </span>
      ))}
    </span>
  );
}

/**
 * Totais de um jovem (atividades, presenças/base e percentual) ou de uma seção (`percentOnly`: só o percentual; as
 * contagens somadas dos jovens não dizem nada e ficam em branco).
 */
function YouthTotals({
  totals,
  label,
  percentOnly = false,
}: {
  totals: AttendanceTotals;
  label: string;
  percentOnly?: boolean;
}) {
  const percent = totals.percent === null ? "sem percentual" : `${totals.percent}% de presença`;
  return (
    <>
      <span className="sr-only">
        {label}
        {percentOnly
          ? percent
          : `${totals.activities} atividades, ${totals.present} presenças em ${totals.counted}, ${percent}`}
      </span>
      <TotalsLine
        className="num tabular-nums"
        values={[
          [
            <span aria-hidden key="a">
              {percentOnly ? "" : totals.activities || "–"}
            </span>,
          ],
          [
            <span aria-hidden key="p">
              {percentOnly ? "" : totals.counted ? `${totals.present}/${totals.counted}` : "–"}
            </span>,
          ],
          [
            <span aria-hidden key="c">
              {totals.percent === null ? "–" : `${totals.percent}%`}
            </span>,
          ],
        ]}
      />
    </>
  );
}
/** Uma célula de marca (jovens e adultos). */
// Contorno de uma seleção de várias células: um retângulo só em volta do bloco, sem célula "ativa" destacada (a marca
// vai para todas). O anel de célula ativa fica para a seleção de uma célula.
const EDGE_TOP = 1;
const EDGE_RIGHT = 2;
const EDGE_BOTTOM = 4;
const EDGE_LEFT = 8;

// memo: ao andar com as setas, só as células que mudam são redesenhadas
const MarkCell = memo(function MarkCell({
  r,
  c,
  row,
  col,
  value,
  selected,
  isActive,
  edges = 0,
  className,
  shadow,
  forecastReadonly,
  id,
}: {
  r: number;
  c: number;
  row: GridRow;
  col: GridColumn;
  value: CellState;
  selected: boolean;
  /** Célula única selecionada: anel em volta dela. */
  isActive: boolean;
  /** Borda da seleção de várias células que passa por esta célula (bits EDGE_*, na orientação da tela). */
  edges?: number;
  className: string;
  /** Linhas da grade como box-shadow (valor CSS), quando variam por célula. */
  shadow?: string;
  forecastReadonly?: boolean;
  id?: string;
}) {
  const data = row.cells[c];
  const mark = value.mark;
  // fora do período mostra "–", igual à marca digitada; célula vazia mostra um ponto (o lugar da marca na grade)
  const shown = mark ?? (data.derived ? "na" : null);
  return (
    <td
      role="gridcell"
      id={id}
      data-cell={`${r}:${c}`}
      aria-selected={selected}
      aria-label={cellLabel(row, col, value, data, forecastReadonly !== undefined)}
      aria-readonly={forecastReadonly || col.locked || undefined}
      title={value.note ?? undefined}
      className={cn(
        "relative border-0 p-0 text-center text-[11px] font-semibold",
        className,
        data.off && "bg-[repeating-linear-gradient(135deg,var(--grid)_0_2px,transparent_2px_6px)]",
        forecastReadonly && "bg-muted/25",
        selected && "bg-primary/10",
      )}
      style={
        data.originFill || shadow
          ? {
              boxShadow: [shadow, data.originFill && `inset 0 -3px 0 ${data.originFill}`].filter(Boolean).join(", "),
            }
          : undefined
      }
    >
      {!data.off &&
        (!col.locked || forecastReadonly !== undefined) &&
        (shown ? (
          <span
            className={cn("mx-auto flex h-5 w-8 items-center justify-center rounded-sm", MARK_TONE[shown])}
            aria-hidden
          >
            {MARK_TEXT[shown]}
          </span>
        ) : (
          <span className="mx-auto block size-1 rounded-full bg-[var(--grid)]" aria-hidden />
        ))}
      {value.review && <span className="absolute bottom-0.5 left-0.5 size-1.5 rounded-full bg-primary" aria-hidden />}
      {value.note && <IconMessage className="absolute top-0.5 right-0.5 size-3 text-muted-foreground" aria-hidden />}
      {isActive ? (
        <span className="pointer-events-none absolute inset-0 rounded-[3px] ring-2 ring-primary ring-inset" />
      ) : (
        edges > 0 && (
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 border-primary",
              edges & EDGE_TOP && "border-t-2",
              edges & EDGE_RIGHT && "border-r-2",
              edges & EDGE_BOTTOM && "border-b-2",
              edges & EDGE_LEFT && "border-l-2",
            )}
          />
        )
      )}
    </td>
  );
});

// Jovens ------------------------------------------------------------------------------------------------------------

function Head({
  columns,
  onSelectColumns,
  activeCol,
  nameWidth,
}: {
  columns: GridColumn[];
  onSelectColumns: (c0: number, c1: number) => void;
  activeCol: number;
  nameWidth: number;
}) {
  const months = useMemo(() => spans(columns.map((col) => monthOf(col.day))), [columns]);
  const corner =
    "sticky left-0 z-30 bg-card p-0 align-bottom shadow-[inset_-2px_0_0_var(--grid-strong),inset_0_-1px_0_var(--grid)]";
  return (
    <thead className="sticky top-0 z-20 bg-card">
      <tr>
        <th className={corner} rowSpan={2}>
          <span className="sr-only">Nome</span>
          <ColumnResizer name="frequencia" width={nameWidth} />
        </th>
        {months.map((m) => (
          <th
            key={m.start}
            colSpan={m.span}
            className="h-6 border-0 bg-card px-1 py-0 text-left align-bottom text-[11px] font-semibold tracking-wide text-muted-foreground uppercase shadow-[inset_2px_0_0_var(--grid-strong)]"
          >
            <span className="sticky left-48">{MONTH_LONG[monthOf(columns[m.start].day)]}</span>
          </th>
        ))}
        <th
          rowSpan={2}
          scope="colgroup"
          className={cn(
            TOTALS_CELL,
            "z-30 h-14 bg-card align-bottom text-[11px] font-semibold tracking-wide text-muted-foreground uppercase shadow-[inset_2px_0_0_var(--grid-strong),inset_0_-2px_0_var(--grid-strong)]",
          )}
        >
          <span className="block pb-1 text-center">Total no ano</span>
          <TotalsLine
            className="pb-1.5"
            values={[
              ["Ativ.", "Atividades com chamada (OK, F, FJ ou ?)"],
              ["Pres.", "Presenças (OK) sobre presenças e faltas (OK + F); FJ e ? não entram na conta"],
              ["%", "Percentual de presença: OK / (OK + F)"],
            ]}
          />
        </th>
      </tr>
      <tr>
        {columns.map((col, c) => (
          <th
            key={col.key}
            data-head={c}
            scope="col"
            className={cn(
              "h-8 border-0 bg-card p-0 text-center align-middle",
              c === 0 && "relative",
              YOUTH_COL,
              col.monthStart
                ? "shadow-[inset_2px_0_0_var(--grid-strong),inset_0_-2px_0_var(--grid-strong)]"
                : "shadow-[inset_1px_0_0_var(--grid),inset_0_-2px_0_var(--grid-strong)]",
            )}
          >
            {c === 0 && <SlidingPill index={activeCol} />}
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelectColumns(c, c)}
              title={`${longDay(col.day)}. Clique para selecionar a coluna.`}
              className="group flex h-full w-full items-center justify-center"
            >
              <span className="sr-only">{longDay(col.day)}</span>
              <DayNumber day={col.day} active={c === activeCol} past={col.past} pill={c} />
            </button>
          </th>
        ))}
      </tr>
    </thead>
  );
}

/** Número do dia; o da célula ativa fica sobre uma pílula roxa clara (`pill`: a que desliza no cabeçalho). */
function DayNumber({
  day,
  active,
  past,
  large,
  provisional,
  pill,
}: {
  day: string;
  active: boolean;
  past: boolean;
  large?: boolean;
  provisional?: boolean;
  /** Índice no cabeçalho com `SlidingPill`: o fundo é dela, não deste número. */
  pill?: number;
}) {
  return (
    <span
      aria-hidden
      data-pill={pill}
      className={cn(
        "relative z-[1] inline-flex items-center justify-center rounded-full px-1.5 num font-semibold tabular-nums",
        large ? "h-7 min-w-8 text-base" : "h-6 min-w-7 text-sm",
        provisional ? "text-destructive" : active || past ? "text-foreground" : "text-muted-foreground",
        active
          ? pill === undefined && (provisional ? "bg-destructive/10" : "bg-primary/20")
          : !provisional && "group-hover:bg-muted",
      )}
    >
      {day ? String(dayOf(day)).padStart(2, "0") : "?"}
    </span>
  );
}

/** Valores seguidos iguais viram um trecho: início e tamanho. */
function spans<K>(keys: K[]) {
  const list: { start: number; span: number }[] = [];
  keys.forEach((key, i) => {
    if (list.length && keys[i - 1] === key) list.at(-1)!.span++;
    else list.push({ start: i, span: 1 });
  });
  return list;
}

/** Antes da primeira pessoa de cada bloco, a faixa do bloco (seção), na cor do ramo. */
function RowGroup({
  f,
  r,
  columns,
  onBand,
  totals,
  collapsed,
  onToggle,
  children,
}: {
  f: FlatRow;
  r: number;
  columns: GridColumn[];
  onBand: (groupIndex: number, c: number) => void;
  totals: AttendanceTotals;
  collapsed: boolean;
  onToggle: (key: string) => void;
  children: React.ReactNode;
}) {
  // Seção recolhida: só a faixa (com o % dela); as linhas somem e a navegação pelas setas as pula.
  if (!f.firstOfGroup) return collapsed ? null : children;
  return (
    <>
      <tr>
        <th
          scope="colgroup"
          className="sticky left-0 z-10 h-6 border-0 px-2 py-0 text-left text-[11px] font-semibold tracking-wide text-foreground uppercase shadow-[inset_-2px_0_0_var(--grid-strong)]"
          style={{ backgroundColor: f.group.fill }}
        >
          <button
            type="button"
            aria-expanded={!collapsed}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onToggle(f.group.key)}
            title={collapsed ? "Mostrar as linhas desta seção" : "Recolher esta seção"}
            className="-mx-2 flex h-6 w-[calc(100%+1rem)] min-w-0 items-center gap-1 px-2 text-left uppercase outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <IconChevronDown
              aria-hidden
              className={cn("size-3.5 shrink-0 transition-transform duration-150", collapsed && "-rotate-90")}
            />
            <span className="truncate">{f.group.title}</span>
            <span className="ml-auto shrink-0 num font-normal tracking-normal normal-case">{f.group.rows.length}</span>
            <span className="sr-only">
              , {f.group.rows.length} pessoas, começa na linha {r + 1}
              {collapsed ? ", recolhida" : ""}
            </span>
          </button>
        </th>
        {columns.map((col, c) => (
          <td
            key={col.key}
            className={cn("h-6 border-0 p-0", col.monthStart && "shadow-[inset_2px_0_0_var(--grid-strong)]")}
            style={{ backgroundColor: f.group.fill }}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Selecionar ${f.group.title} em ${longDay(col.day)}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onBand(f.groupIndex, c)}
              className="block h-full w-full hover:bg-foreground/10"
            />
          </td>
        ))}
        <td
          className={cn(TOTALS_CELL, "h-6 text-[11px] font-semibold text-foreground")}
          style={{ backgroundColor: f.group.fill, boxShadow: "inset 2px 0 0 var(--grid-strong)" }}
        >
          <YouthTotals totals={totals} label={`${f.group.title}: `} percentOnly />
        </td>
      </tr>
      {!collapsed && children}
    </>
  );
}

const Row = memo(function Row({
  r,
  row,
  cells,
  columns,
  sel,
  selEdge,
  activeCol,
  canEdit,
  absence,
}: {
  r: number;
  row: GridRow;
  cells: CellState[];
  columns: GridColumn[];
  /** c0 * 10000 + c1 da seleção nesta linha, ou -1 (número, para o memo comparar barato). */
  sel: number;
  /** EDGE_TOP / EDGE_BOTTOM quando esta linha é a primeira / a última da seleção. */
  selEdge: number;
  activeCol: number;
  canEdit: boolean;
  /** Alerta de faltas codificado (encodeAbsence), "" = nenhum: texto, para o memo comparar barato. */
  absence: string;
}) {
  const c0 = sel < 0 ? -1 : Math.floor(sel / 10000);
  const c1 = sel < 0 ? -1 : sel % 10000;
  return (
    <tr aria-rowindex={r + 1}>
      <th
        scope="row"
        className={cn(
          "sticky left-0 z-10 h-7 border-0 bg-card px-2 py-0 text-left text-xs font-normal tracking-normal text-foreground normal-case shadow-[inset_-2px_0_0_var(--grid-strong),inset_0_-1px_0_var(--grid)]",
          NAME_W,
        )}
        title={row.fullName}
      >
        <span className="flex items-center gap-1.5">
          <span data-name-fit className={cn("truncate", c0 >= 0 && "font-semibold")}>
            {row.name}
          </span>
          {absence && (
            <AbsenceFlag
              associateId={row.associateId}
              count={decodeAbsence(absence)}
              name={row.name}
              canEdit={canEdit}
            />
          )}
          {row.tag && (
            <span className="shrink-0 rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground">{row.tag}</span>
          )}
        </span>
      </th>
      {columns.map((col, c) => (
        <MarkCell
          key={col.key}
          r={r}
          c={c}
          row={row}
          col={col}
          value={cells[c]}
          selected={c >= c0 && c <= c1}
          isActive={c === activeCol}
          edges={c >= c0 && c <= c1 ? selEdge | (c === c0 ? EDGE_LEFT : 0) | (c === c1 ? EDGE_RIGHT : 0) : 0}
          className={cn(
            "h-7 scroll-mt-16 scroll-mr-36 scroll-ml-[calc(var(--name-w)+1rem)] max-sm:scroll-mb-48",
            YOUTH_COL,
            col.monthStart
              ? "shadow-[inset_2px_0_0_var(--grid-strong),inset_0_-1px_0_var(--grid)]"
              : "shadow-[inset_1px_0_0_var(--grid),inset_0_-1px_0_var(--grid)]",
          )}
        />
      ))}
      <td
        className={cn(
          TOTALS_CELL,
          "h-7 bg-card text-xs text-foreground shadow-[inset_2px_0_0_var(--grid-strong),inset_0_-1px_0_var(--grid)]",
        )}
      >
        <YouthTotals
          totals={attendanceTotals(cells.filter((_, c) => !row.cells[c].off).map((cell) => cell.mark))}
          label={`${row.name}: `}
        />
      </td>
    </tr>
  );
});

// Adultos: como a planilha, um lançamento por linha (mês, dia e rótulo por extenso), adultos nas colunas ---------

const ADULT_COL = "w-20 min-w-20 max-w-20";
/** Nomes maiores apertam um pouco as letras para caber inteiros na coluna. */
const nameFit = (name: string) =>
  name.length > 10 ? "text-[11px] tracking-tighter" : name.length > 8 && "tracking-tight";

function AdultTable({
  flat,
  groups,
  columns,
  state,
  rect,
  active,
  onSelectSessions,
  onSelectGroup,
  highlightBelow,
  busy,
  onMoveSession,
  forecast,
  gridId,
}: {
  flat: FlatRow[];
  groups: GridGroup[];
  columns: GridColumn[];
  state: CellState[][];
  rect: { r0: number; r1: number; c0: number; c1: number } | null;
  active: Pos | null;
  onSelectSessions: (c0: number, c1: number) => void;
  onSelectGroup: (groupIndex: number) => void;
  highlightBelow: number | null;
  busy: boolean;
  forecast?: ForecastMode;
  gridId: string;
  /** Editor: muda a ordem dos lançamentos de uma mesma data (arrastar a alça do rótulo, ou setas nela). */
  onMoveSession?: (id: string, target: string, place: "before" | "after") => void;
}) {
  const single = !!rect && rect.r0 === rect.r1 && rect.c0 === rect.c1;
  // atividades realizadas: lançamentos já passados (os futuros ainda podem não acontecer)
  const held = columns.filter((col) => col.past).length;
  const months = useMemo(
    () =>
      spans(
        columns.map((col) => {
          const day = col.day || col.provisionalDay;
          return day ? monthOf(day) : -1;
        }),
      ),
    [columns],
  );
  const monthAt = new Map(months.map((m) => [m.start, m.span]));
  // linha mais forte no começo de cada bloco (seção, área); valores CSS, porque variam por célula
  const left = (r: number) => (flat[r].firstOfGroup ? "inset 2px 0 0 var(--grid-strong)" : "inset 1px 0 0 var(--grid)");
  const sticky = "sticky z-10 border-0 bg-card";
  // ordem dentro da data: só entre lançamentos do mesmo dia (o dia é o "pai" para as setas)
  const dayOf = useMemo(() => new Map(columns.map((col) => [col.key, col.day])), [columns]);
  const perDay = useMemo(() => {
    const count = new Map<string, number>();
    for (const col of columns) count.set(col.day, (count.get(col.day) ?? 0) + 1);
    return count;
  }, [columns]);
  const drag = useTreeDrag({
    flat: true,
    order: columns.map((col) => col.key),
    parentOf: (key) => dayOf.get(key) ?? null,
    labelOf: (key) => {
      const col = columns.find((c) => c.key === key);
      return col ? `${columnDateLabel(col)}${col.label ? ` ${col.label}` : " sem rótulo"}` : key;
    },
    dropError: (key, target) =>
      key !== target && dayOf.get(key) !== undefined && dayOf.get(key) === dayOf.get(target)
        ? null
        : "Só dá para mudar a ordem dentro da mesma data.",
    onDrop: (key, target, place) => {
      if (place !== "inside") onMoveSession?.(key, target, place);
    },
  });
  return (
    <table
      className={cn(
        "w-max min-w-0 border-separate border-spacing-0 text-xs select-none",
        "[--grid-strong:color-mix(in_oklab,var(--foreground)_28%,var(--card))] [--grid:color-mix(in_oklab,var(--foreground)_10%,var(--card))]",
      )}
    >
      <colgroup>
        <col span={3} />
        {flat.map((f, r) => (
          <col key={f.row.key} className={single && r === active?.r ? "bg-primary/[0.06]" : undefined} />
        ))}
        {!forecast && <col />}
      </colgroup>
      <thead className="sticky top-0 z-20 bg-card">
        <tr>
          <th
            rowSpan={forecast ? 2 : 3}
            colSpan={3}
            className="sticky left-0 z-30 border-0 bg-card px-3 py-0 text-left align-bottom shadow-[inset_-2px_0_0_var(--grid-strong),inset_0_-2px_0_var(--grid-strong)]"
          >
            {!forecast && (
              <span className="block pb-1 text-xs font-normal tracking-normal text-muted-foreground normal-case">
                <strong className="num font-semibold text-foreground">{held}</strong>{" "}
                {held === 1 ? "atividade realizada" : "atividades realizadas"}
              </span>
            )}
            <span className="block pb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              Data
            </span>
          </th>
          {groups.map((group, g) => (
            <th
              key={group.key}
              colSpan={group.rows.length}
              scope="colgroup"
              className="h-6 border-0 p-0 shadow-[inset_2px_0_0_var(--grid-strong)]"
              style={{ backgroundColor: group.fill }}
            >
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onSelectGroup(g)}
                title={`Selecionar ${group.title} no lançamento ativo`}
                className="block h-full w-full truncate px-2 text-center text-[11px] font-semibold tracking-wide text-foreground uppercase hover:bg-foreground/10"
              >
                {group.title}
              </button>
            </th>
          ))}
          {!forecast && (
            <th
              rowSpan={3}
              scope="col"
              title="Presentes no lançamento: SIM sobre SIM + NÃO"
              className="sticky right-0 z-30 w-18 max-w-18 min-w-18 border-0 bg-card px-1 py-0 pb-2 text-center align-bottom text-[11px] font-semibold tracking-wide text-muted-foreground uppercase shadow-[inset_2px_0_0_var(--grid-strong),inset_0_-2px_0_var(--grid-strong)]"
            >
              Presentes
            </th>
          )}
        </tr>
        <tr>
          {flat.map((f, r) => {
            return (
              <th
                key={f.row.key}
                scope="col"
                title={f.row.fullName}
                className={cn(
                  "h-7 border-0 bg-card px-0.5 py-0 text-center text-xs font-semibold tracking-normal normal-case",
                  r === 0 && "relative",
                  ADULT_COL,
                )}
                style={{
                  boxShadow: `${left(r)}, ${forecast ? "inset 0 -2px 0 var(--grid-strong)" : "inset 0 -1px 0 var(--grid)"}`,
                }}
              >
                {r === 0 && <SlidingPill index={single && active ? active.r : -1} />}
                <span
                  data-pill={r}
                  className={cn(
                    "relative z-[1] inline-block max-w-full truncate rounded-full px-1 py-0.5 text-foreground",
                    nameFit(f.row.name),
                  )}
                >
                  {f.row.name}
                </span>
              </th>
            );
          })}
        </tr>
        {!forecast && (
          <tr>
            {flat.map((f, r) => {
              const { present, counted, percent } = attendanceTotals(state[r].map((c) => c.mark));
              const low = highlightBelow !== null && percent !== null && percent < highlightBelow;
              return (
                <th
                  key={f.row.key}
                  className={cn(
                    "h-10 border-0 bg-card px-1 py-0.5 text-center text-[11px] leading-tight font-normal tracking-normal text-muted-foreground normal-case",
                    ADULT_COL,
                  )}
                  style={{ boxShadow: `${left(r)}, inset 0 -2px 0 var(--grid-strong)` }}
                >
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 num tabular-nums",
                      low && "bg-destructive/10 font-semibold text-destructive",
                    )}
                  >
                    {percent === null ? "–" : `${percent}%`}
                  </span>
                  <span className="block num tabular-nums" title="SIM sobre SIM + NÃO no ano">
                    {counted ? `${present}/${counted}` : "–"}
                  </span>
                  <span className="sr-only">
                    {" "}
                    de presença no ano{counted ? `, ${present} de ${counted}` : ""}
                    {low ? `, abaixo de ${highlightBelow}%` : ""}
                  </span>
                </th>
              );
            })}
          </tr>
        )}
      </thead>
      <tbody>
        {columns.map((col, c) => {
          const span = monthAt.get(c);
          const displayDay = col.day || col.provisionalDay || "";
          const rowActive = !!rect && rect.c0 === rect.c1 && c === rect.c0;
          // Todas as linhas usam o mesmo separador horizontal. A alça destaca apenas o destino do arraste.
          const dropPlace = drag.dropFor(col.key);
          const top =
            dropPlace === "before"
              ? "inset 0 2px 0 var(--color-primary)"
              : dropPlace === "after"
                ? "inset 0 -2px 0 var(--color-primary)"
                : "inset 0 1px 0 var(--grid)";
          const movable = !!col.day && !!onMoveSession && (perDay.get(col.day) ?? 0) > 1;
          const selectRow = () => onSelectSessions(c, c);
          return (
            <tr
              key={col.key}
              className={cn("group/row", rowActive && "bg-primary/[0.04]", drag.dragKey === col.key && "opacity-50")}
              {...(onMoveSession ? drag.rowProps(col.key) : {})}
            >
              {span !== undefined && (
                <th
                  rowSpan={span}
                  scope="rowgroup"
                  title={displayDay ? MONTH_LONG[monthOf(displayDay)] : undefined}
                  className={cn(
                    sticky,
                    "left-0 w-8 max-w-8 min-w-8 p-0 align-middle text-xs font-bold tracking-wide text-foreground uppercase",
                  )}
                  style={{ boxShadow: top }}
                >
                  <span className="mx-auto block w-fit rotate-180 [writing-mode:vertical-rl]">
                    {displayDay ? (span === 1 ? MONTH_SHORT : MONTH_LONG)[monthOf(displayDay)] : ""}
                  </span>
                </th>
              )}
              <th
                scope="row"
                data-cell={`s:${c}`}
                className={cn(sticky, "left-8 h-9 w-12 max-w-12 min-w-12 p-0 text-center")}
                style={{ boxShadow: top }}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={selectRow}
                  title={
                    forecast
                      ? columnDateLabel(col)
                      : `${columnDateLabel(col)}. Clique para selecionar o lançamento; clique direito para mais ações.`
                  }
                  className="group flex h-full w-full items-center justify-center"
                >
                  <span className="sr-only">{columnDateLabel(col)}</span>
                  <DayNumber day={displayDay} active={rowActive} past={col.past} large provisional={!col.day} />
                </button>
              </th>
              <th
                data-cell={`s:${c}`}
                className={cn(
                  sticky,
                  "left-20 p-0 text-left",
                  forecast ? "w-24 max-w-24 min-w-24 sm:w-36 sm:max-w-36 sm:min-w-36" : "w-36 max-w-36 min-w-36",
                )}
                style={{ boxShadow: `inset -2px 0 0 var(--grid-strong), ${top}` }}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={selectRow}
                  title={col.linked ? "Evento vinculado ao Ações" : undefined}
                  aria-label={
                    col.linked ? `${col.label ?? "Atividade"} · ${columnDateLabel(col)} · Evento vinculado` : undefined
                  }
                  className={cn(
                    "flex h-full w-full items-center px-2 text-left text-[11px] leading-tight font-semibold tracking-wide uppercase",
                    rowActive ? "text-primary" : "text-foreground hover:text-primary",
                  )}
                >
                  <span className="min-w-0">
                    <span className="line-clamp-2">{col.label ?? ""}</span>
                  </span>
                  {!col.label && <span className="sr-only">Sem rótulo</span>}
                </button>
                {movable && (
                  // por cima, na ponta direita: não ocupa lugar, os rótulos ficam alinhados com os das outras datas
                  <DragHandle
                    id={col.key}
                    {...drag.handleProps(col.key)}
                    disabled={busy}
                    className="absolute top-1/2 right-1 ml-0 -translate-y-1/2 bg-card opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100"
                  />
                )}
              </th>
              {flat.map((f, r) => (
                <MarkCell
                  key={f.row.key}
                  r={r}
                  c={c}
                  row={f.row}
                  col={col}
                  value={state[r][c]}
                  selected={rect !== null && r >= rect.r0 && r <= rect.r1 && c >= rect.c0 && c <= rect.c1}
                  isActive={single && rowActive && r === active?.r}
                  edges={
                    rect && r >= rect.r0 && r <= rect.r1 && c >= rect.c0 && c <= rect.c1
                      ? (c === rect.c0 ? EDGE_TOP : 0) |
                        (c === rect.c1 ? EDGE_BOTTOM : 0) |
                        (r === rect.r0 ? EDGE_LEFT : 0) |
                        (r === rect.r1 ? EDGE_RIGHT : 0)
                      : 0
                  }
                  className={cn(
                    "h-9 max-sm:scroll-mb-48",
                    ADULT_COL,
                    forecast ? "scroll-mt-14 scroll-ml-44 sm:scroll-ml-56" : "scroll-mt-24 scroll-mr-18 scroll-ml-56",
                  )}
                  id={forecast ? `${gridId}-${r}-${c}` : undefined}
                  forecastReadonly={forecast && !canForecast(forecast, f.row, col)}
                  shadow={`${left(r)}, ${top}`}
                />
              ))}
              {!forecast && <SessionTotal marks={flat.map((_, r) => state[r][c].mark)} top={top} locked={col.locked} />}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Total de um lançamento (adultos): quantos SIM entre os SIM + NÃO, preso à direita. */
function SessionTotal({ marks, top, locked }: { marks: (AnyMark | null)[]; top: string; locked?: boolean }) {
  const { present, counted } = attendanceTotals(marks);
  return (
    <td
      className={cn(
        "sticky right-0 z-10 w-18 max-w-18 min-w-18 border-0 bg-card px-1 py-0 text-center num text-xs tabular-nums",
      )}
      style={{ boxShadow: `inset 2px 0 0 var(--grid-strong), ${top}` }}
    >
      {locked ? null : counted ? (
        <>
          <span aria-hidden>
            {present}/{counted}
          </span>
          <span className="sr-only">
            {present} presentes de {counted}
          </span>
        </>
      ) : (
        <span className="text-muted-foreground">–</span>
      )}
    </td>
  );
}

function columnDateLabel(column: GridColumn) {
  if (column.day) return longDay(column.day);
  return column.provisionalDay ? `${longDay(column.provisionalDay)} · Data a definir` : "Data a definir";
}

function cellLabel(row: GridRow, col: GridColumn, value: CellState, data: GridCell, forecast: boolean) {
  const blank = forecast ? "sem resposta" : row.percent !== undefined ? "a confirmar" : "sem marca";
  const what =
    !forecast && col.locked
      ? "frequência disponível no dia da atividade"
      : data.off
        ? "sem atividade"
        : value.mark
          ? forecast
            ? forecastMarkLabel(value.mark)
            : MARK_LABELS[value.mark]
          : data.derived
            ? "fora do período"
            : blank;
  return `${row.name}, ${columnDateLabel(col)}${col.label ? ` ${col.label}` : ""}: ${what}${value.review ? ", para revisar" : ""}${value.note ? `, observação: ${value.note}` : ""}`;
}

/**
 * Barra acima da grade: diz o que está selecionado e o que dá para fazer, e as ações vêm logo depois da frase (não
 * na outra ponta), para o olho ir do que foi escolhido ao botão. O estado da gravação fica no fim.
 */
function CellBar({
  kind,
  flat,
  columns,
  state,
  active,
  rect,
  status,
  canEdit,
  columnSelected,
  actions,
  specials,
  forecast,
  forecastCount,
  forecastBlocked,
}: {
  kind: GridKind;
  flat: FlatRow[];
  columns: GridColumn[];
  state: CellState[][];
  active: Pos | null;
  rect: { r0: number; r1: number; c0: number; c1: number } | null;
  status: string;
  canEdit: boolean;
  /** Adultos: a coluna inteira de um lançamento (clique na data). */
  columnSelected: boolean;
  actions: React.ReactNode;
  specials?: React.ReactNode;
  forecast: boolean;
  /** Previsão: quantas células da seleção a pessoa pode responder, e por que a ativa não aceita resposta. */
  forecastCount: number;
  forecastBlocked: string | null;
}) {
  // as teclas de cada marca ficam na legenda; ao lado da frase vêm os botões
  let text: React.ReactNode = canEdit ? "Clique numa célula para marcar" : "Seu acesso é de Consulta: só vê.";
  let hint: React.ReactNode = null;
  if (active && rect && flat[active.r]) {
    const many = rect.r0 !== rect.r1 || rect.c0 !== rect.c1;
    const people = rect.r1 - rect.r0 + 1;
    const dates = rect.c1 - rect.c0 + 1;
    if (columnSelected) {
      text = (
        <>
          <strong className="num font-semibold">{columnDateLabel(columns[rect.c0])}</strong> · {people}{" "}
          {people === 1 ? "pessoa" : "pessoas"}
          {/* na frequência o nome está no campo Atividade, logo ao lado */}
          {(forecast || !canEdit) && columns[rect.c0].label && (
            <strong className="font-semibold"> · {columns[rect.c0].label}</strong>
          )}
        </>
      );
      if (columns[rect.c0].locked)
        hint = forecast ? "aguarde a definição da data para responder" : "defina a data para lançar frequência";
    } else if (many) {
      text = (
        <>
          <strong className="font-semibold">{people * dates} células</strong> · {people}{" "}
          {people === 1 ? "pessoa" : "pessoas"} × {dates}{" "}
          {dates === 1 ? (kind === "jovens" ? "sábado" : "lançamento") : kind === "jovens" ? "sábados" : "lançamentos"}
        </>
      );
      if (forecast && forecastCount < people * dates)
        hint = forecastCount ? `${forecastCount} que você pode responder` : "nenhuma que você possa responder";
    } else {
      const f = flat[active.r];
      const col = columns[active.c];
      const data = f.row.cells[active.c];
      const value = state[active.r][active.c];
      const what =
        !forecast && col.locked
          ? "Defina a data para lançar frequência"
          : data.off
            ? "Sem atividade"
            : value.mark
              ? forecast
                ? forecastMarkLabel(value.mark)
                : MARK_LABELS[value.mark]
              : data.derived
                ? "Fora do período"
                : forecast
                  ? "Sem resposta"
                  : kind === "adultos"
                    ? "A confirmar"
                    : "Sem marca";
      text = (
        <>
          <strong className="font-semibold">{f.row.fullName}</strong>
          <span className="text-muted-foreground"> · {data.originName ?? f.group.title} · </span>
          <span className="num">{columnDateLabel(col)}</span>
          {col.label && <strong className="font-semibold"> · {col.label}</strong>}
          <span className="text-muted-foreground"> · </span>
          {what}
          {value.review && <span className="font-medium text-primary"> · Para revisar</span>}
          {value.note && <span className="text-muted-foreground"> · {value.note}</span>}
        </>
      );
      hint = forecastBlocked;
    }
  }
  return (
    // no celular, presa embaixo: cresce com o texto da célula sem empurrar a grade sob o dedo
    <div className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b px-3 py-1.5 text-xs max-sm:sticky max-sm:bottom-0 max-sm:z-40 max-sm:order-1 max-sm:border-t max-sm:border-b-0 max-sm:bg-card max-sm:pb-[max(0.375rem,env(safe-area-inset-bottom))]">
      <p
        className="m-0 min-w-0 py-0.5 break-words max-sm:max-h-[35dvh] max-sm:w-full max-sm:overflow-y-auto max-sm:text-sm"
        aria-live="polite"
      >
        {rect && rect.c0 === rect.c1 && columns[rect.c0]?.linked && (
          <span className="mr-1.5 inline-flex align-middle text-primary" title="Evento vinculado ao Ações">
            <IconLink className="size-3.5" aria-hidden />
            <span className="sr-only">Evento vinculado ao Ações</span>
          </span>
        )}
        {text}
        {hint && <span className="text-muted-foreground"> · {hint}</span>}
      </p>
      <div className="flex flex-wrap items-center gap-1.5 empty:hidden max-sm:order-1 max-sm:w-full max-sm:gap-2 max-sm:[&_[data-answer]]:flex-1 max-sm:[&_[data-answer]]:text-sm max-sm:[&_[data-slot=toggle-group]]:min-w-48 max-sm:[&_[data-slot=toggle-group]]:flex-1 pointer-coarse:[&_button]:h-11 pointer-coarse:[&_input]:h-11">
        {actions}
      </div>
      {/* avisos que filtram a grade: sempre à direita, no mesmo lugar */}
      {specials && (
        <div className="ml-auto flex flex-wrap items-center gap-1.5 max-sm:order-1 max-sm:ml-0">{specials}</div>
      )}
      <span
        className={cn(
          "w-16 shrink-0 text-right text-muted-foreground max-sm:order-2 max-sm:empty:hidden",
          !specials && "ml-auto",
        )}
        role="status"
      >
        {status}
      </span>
    </div>
  );
}

type Track = (work: () => Promise<{ error?: string }>, revert: () => void) => Promise<void>;

/** Outro lançamento na mesma data (barra e menu de contexto da data). */
const addSessionOn = (track: Track, column: GridColumn) =>
  void track(
    () => saveSession(null, column.day, ""),
    () => undefined,
  );

/** Excluir o lançamento, com confirmação (barra e menu de contexto da data). */
async function confirmDeleteSession(track: Track, column: GridColumn) {
  const ok = await confirmRemoveSession({ linked: column.linked, label: column.label, date: columnDateLabel(column) });
  if (ok)
    void track(
      () => deleteSession(column.key),
      () => undefined,
    );
}

/**
 * Ações da atividade, depois das marcas. Com a linha inteira de um lançamento de adultos selecionada (`column`): o nome,
 * "Outro nesta data", o evento do Ações (`children`, que aparece também com uma célula só) e excluir por último.
 */
function SessionTools({
  column,
  track,
  children,
}: {
  column: GridColumn | null;
  track: Track;
  children: React.ReactNode;
}) {
  const [label, setLabel] = useState(column?.label ?? "");
  const [source, setSource] = useState(column);
  if (source !== column) {
    setSource(column);
    setLabel(column?.label ?? "");
  }
  if (!column) return <>{children}</>;
  const commit = () => {
    if (label.trim() === (column.label ?? "")) return;
    void track(
      () => saveSession(column.key, null, label),
      () => setLabel(column.label ?? ""),
    );
  };
  return (
    <>
      <span className="flex items-center gap-1.5">
        <label className="font-medium" htmlFor="session-label">
          Atividade
        </label>
        <Input
          id="session-label"
          data-session-label
          value={label}
          maxLength={40}
          placeholder="ex.: CDE"
          aria-description={`Rótulo do lançamento · ${columnDateLabel(column)}`}
          className="w-32"
          onChange={(event) => setLabel(event.target.value.toLocaleUpperCase("pt-BR"))}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
            }
            if (event.key === "Escape") setLabel(column.label ?? "");
          }}
        />
      </span>
      {column.day && (
        <Button variant="outline" title="Outro lançamento nesta data" onClick={() => addSessionOn(track, column)}>
          Outro nesta data
        </Button>
      )}
      {children}
      <Button variant="ghost" className="text-destructive" onClick={() => void confirmDeleteSession(track, column)}>
        {removeSessionLabel(column.linked)}…
      </Button>
    </>
  );
}

function Legend({ kind, forecast, canEdit }: { kind: GridKind; forecast: boolean; canEdit: boolean }) {
  const marks = (forecast ? ["sim", "nao"] : kind === "jovens" ? YOUTH_MARKS : ADULT_MARKS) as readonly AnyMark[];
  const keyOf = (mark: AnyMark) =>
    Object.entries(kind === "jovens" ? YOUTH_KEYS : ADULT_KEYS)
      .filter(([, m]) => m === mark)
      .map(([k]) => k.toUpperCase())
      .join(" ou ");
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t px-3 py-2 text-[11px] text-muted-foreground max-sm:order-2">
      {marks.map((mark) => (
        <span key={mark} className="inline-flex items-center gap-1.5">
          <span
            className={cn("inline-flex h-5 w-8 items-center justify-center rounded-sm font-semibold", MARK_TONE[mark])}
          >
            {MARK_TEXT[mark]}
          </span>
          {forecast ? forecastMarkLabel(mark) : MARK_LABELS[mark]}{" "}
          {canEdit && <kbd className="font-sans text-[11px] pointer-coarse:hidden">({keyOf(mark)})</kbd>}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex h-5 w-8 items-center justify-center">
          <span className="block size-1 rounded-full bg-border" />
        </span>
        {forecast ? "Sem resposta" : kind === "adultos" ? "A confirmar (sem marca)" : "Sem marca"}
      </span>
      {kind === "jovens" && (
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-5 w-8 rounded-sm bg-[repeating-linear-gradient(135deg,var(--color-border)_0_2px,transparent_2px_6px)]" />
          Sem atividade na seção
        </span>
      )}
      {kind === "jovens" && (
        <span className="inline-flex items-center gap-1.5">
          <IconAlertTriangle className="size-3.5 text-destructive" aria-hidden />
          3 faltas seguidas
          <IconAlertTriangle className="ml-1 size-3.5 text-caution" aria-hidden />5 no ano
        </span>
      )}
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block size-1.5 rounded-full bg-primary" />
        Para revisar
      </span>
      {canEdit && (
        <span className="pointer-coarse:hidden">
          Setas navegam · {kind === "adultos" && "Enter abre a observação · "}Delete limpa · Shift+setas ou arrastar
          seleciona várias
        </span>
      )}
    </div>
  );
}
