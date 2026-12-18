"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { DragHandle, useTreeDrag } from "@geas/ui/components/tree-drag";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import {
  IconAlertTriangle,
  IconCalendarPlus,
  IconChevronDown,
  IconEraser,
  IconPencil,
  IconTrash,
} from "@tabler/icons-react";
import type { AbsenceCount } from "@/lib/associates/attendance-alerts";
import { AbsenceFlag } from "./absence-flag";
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
import {
  absenceCounts,
  COLLAPSED_SECTIONS_COOKIE,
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
type CellState = { mark: AnyMark | null; review: boolean };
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
      <span className="w-6 shrink-0 text-center font-semibold" aria-hidden>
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
  groups.flatMap((g) => g.rows.map((row) => row.cells.map((cell) => ({ mark: cell.mark, review: cell.review }))));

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
  const [activeState, setActive] = useState<Pos | null>(flat.length ? { r: 0, c: todayColumn(columns) } : null);
  const [anchorState, setAnchor] = useState<Pos | null>(activeState);
  // a seleção sempre dentro da grade (lançamento excluído, período menor, seção oculta)
  const rowCount = flat.length;
  const colCount = columns.length;
  const active = useMemo(() => fitPos(activeState, rowCount, colCount), [activeState, rowCount, colCount]);
  const anchor = useMemo(() => fitPos(anchorState, rowCount, colCount), [anchorState, rowCount, colCount]);
  // estado local das marcas; volta ao do servidor quando a página é revalidada (lançamentos, sem atividade)
  const [stored, setState] = useState(() => initState(groups));
  const [source, setSource] = useState(groups);
  let state = stored;
  if (source !== groups) {
    // já neste render: o estado antigo tem outro tamanho
    state = initState(groups);
    setSource(groups);
    setState(state);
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
  const gridRef = useRef<HTMLDivElement>(null);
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
  useEffect(() => {
    if (!active) return;
    gridRef.current
      ?.querySelector<HTMLElement>(`[data-cell="${active.r}:${active.c}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  // abre no mês atual
  useEffect(() => {
    let c = todayColumn(columns);
    while (c > 0 && !columns[c].firstOfDay) c--;
    gridRef.current
      ?.querySelector<HTMLElement>(`[data-head="${c}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "center" });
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
      for (let c = rect.c0; c <= rect.c1; c++) if (!flat[r]?.row.cells[c]?.off) list.push({ r, c });
    }
    return list;
  }, [rect, flat, kind, collapsed]);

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
        next[r][c] = { mark, review: mark ? next[r][c].review : false };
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
    setActive(next);
    if (!extend) setAnchor(next);
  };

  const presentMark: AnyMark = kind === "jovens" ? "ok" : "sim";
  const keys: Record<string, AnyMark> = kind === "jovens" ? YOUTH_KEYS : ADULT_KEYS;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!active || (event.target as HTMLElement).closest("input, textarea, button, [role=menu]")) return;
    const { r, c } = active;
    const jump = event.ctrlKey || event.metaKey;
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
            Enter: { r: event.shiftKey ? r - 1 : r + 1, c },
          }
        : {
            ArrowUp: { r, c: jump ? 0 : c - 1 },
            ArrowDown: { r, c: jump ? columns.length - 1 : c + 1 },
            ArrowLeft: { r: jump ? 0 : r - 1, c },
            ArrowRight: { r: jump ? flat.length - 1 : r + 1, c },
            Home: { r: 0, c },
            End: { r: flat.length - 1, c },
            Enter: { r, c: event.shiftKey ? c - 1 : c + 1 },
          };
    if (step[event.key]) {
      event.preventDefault();
      move(step[event.key], event.shiftKey && event.key !== "Enter");
      return;
    }
    if (event.key === "Escape") {
      setAnchor(active);
      return;
    }
    if (!canEdit || jump || event.altKey) return;
    const mark = keys[event.key.toLowerCase()];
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
    dragging.current = true;
    setActive(pos);
    if (!event.shiftKey || !anchor) setAnchor(pos);
  };
  const onMouseOver = (event: MouseEvent) => {
    if (!dragging.current) return;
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
    setAnchor({ r: flat.length - 1, c: c1 });
    setActive({ r: 0, c: c0 });
  };

  // --- ações da seleção (barra e menu de contexto) ---------------------------------------------------------------
  const selection = selectedCells();
  const fillPresent = () =>
    applyMark(
      selection.filter(({ r, c }) => !state[r][c].mark && !flat[r].row.cells[c].derived),
      presentMark,
    );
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
  const singleColumn =
    kind === "adultos" && rect && rect.c0 === rect.c1 && rect.r0 === 0 && rect.r1 === flat.length - 1
      ? columns[rect.c0]
      : null;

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
        withMark.length > 0 && {
          label: (
            <MenuMark
              symbol={<span className="mx-auto block size-1.5 rounded-full bg-primary" />}
              text={review ? "Tirar de “para revisar”" : "Marcar para revisar"}
            />
          ),
          onSelect: () => applyReview(withMark, !review),
        },
      ],
      [dayOff],
    ];
  };

  /** Clique direito na data de um lançamento de adultos: seleciona o lançamento e oferece as ações de um clique. */
  const sessionMenu = (c: number): RowActionGroups => {
    const column = columns[c];
    if (!column || !canEdit) return [];
    selectColumns(c, c);
    const blank = flat.flatMap((f, r) => (!state[r][c].mark && !f.row.cells[c].derived ? [{ r, c }] : []));
    const marked = flat.flatMap((_, r) => (state[r][c].mark ? [{ r, c }] : []));
    const review = marked.length > 0 && marked.every((p) => state[p.r][p.c].review);
    return [
      [
        blank.length > 0 && {
          label: (
            <MenuMark
              symbol={<span className={MARK_TEXT_TONE.sim}>{MARK_TEXT.sim}</span>}
              text={`Todos SIM (${blank.length} em branco)`}
            />
          ),
          onSelect: () => applyMark(blank, presentMark),
        },
        marked.length > 0 && {
          label: (
            <MenuMark
              symbol={<span className="mx-auto block size-1.5 rounded-full bg-primary" />}
              text={review ? "Tirar de “para revisar”" : "Marcar para revisar"}
            />
          ),
          onSelect: () => applyReview(marked, !review),
        },
      ],
      [
        {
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
              text="Editar a atividade"
            />
          ),
          onSelect: () =>
            requestAnimationFrame(() => document.querySelector<HTMLInputElement>("[data-session-label]")?.focus()),
        },
      ],
      [
        {
          label: <MenuMark symbol={<IconTrash className="mx-auto size-3.5" />} text="Excluir lançamento…" />,
          destructive: true,
          onSelect: () => void confirmDeleteSession(track, column),
        },
      ],
    ];
  };

  const busy = pending > 0;
  const status = busy ? "Salvando…" : saved ? "Salvo" : "";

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
        columnSelected={Boolean(singleColumn)}
        specials={specials}
        actions={
          canEdit && rect ? (
            <SessionTools column={singleColumn} track={track}>
              {selection.length > 0 && (
                <Button variant="outline" onClick={fillPresent}>
                  {kind === "jovens" ? "Todos presentes" : "Todos SIM"}
                </Button>
              )}
              {block && (
                <Button variant="outline" onClick={toggleOff}>
                  {blockAllOff ? "Teve atividade" : "Sem atividade"}
                </Button>
              )}
              {reviewable.length > 0 && (
                <Button variant="outline" onClick={() => applyReview(reviewable, !allReview)}>
                  {allReview ? "Revisado" : "Marcar para revisar"}
                </Button>
              )}
            </SessionTools>
          ) : null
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
            aria-rowcount={flat.length}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onMouseDown={onMouseDown}
            onMouseOver={onMouseOver}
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
            onMoveSession={
              canEdit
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
      <Legend kind={kind} />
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
  const i = columns.findIndex((c) => !c.past);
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

function MarkCell({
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
}) {
  const data = row.cells[c];
  const mark = value.mark;
  // fora do período mostra "–", igual à marca digitada; célula vazia mostra um ponto (o lugar da marca na grade)
  const shown = mark ?? (data.derived ? "na" : null);
  return (
    <td
      role="gridcell"
      data-cell={`${r}:${c}`}
      aria-selected={selected}
      aria-label={cellLabel(row, col, value, data.derived, data.off)}
      className={cn(
        "relative border-0 p-0 text-center text-[11px] font-semibold",
        className,
        data.off && "bg-[repeating-linear-gradient(135deg,var(--grid)_0_2px,transparent_2px_6px)]",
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
}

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
              YOUTH_COL,
              col.monthStart
                ? "shadow-[inset_2px_0_0_var(--grid-strong),inset_0_-2px_0_var(--grid-strong)]"
                : "shadow-[inset_1px_0_0_var(--grid),inset_0_-2px_0_var(--grid-strong)]",
            )}
          >
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelectColumns(c, c)}
              title={`${longDay(col.day)}. Clique para selecionar a coluna.`}
              className="group flex h-full w-full items-center justify-center"
            >
              <span className="sr-only">{longDay(col.day)}</span>
              <DayNumber day={col.day} active={c === activeCol} past={col.past} />
            </button>
          </th>
        ))}
      </tr>
    </thead>
  );
}

/** Número do dia; o da célula ativa vira uma pílula roxa (como o cabeçalho de uma planilha). */
function DayNumber({ day, active, past, large }: { day: string; active: boolean; past: boolean; large?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex items-center justify-center rounded-full px-1.5 num font-semibold tabular-nums transition-colors",
        large ? "h-7 min-w-8 text-base" : "h-6 min-w-7 text-sm",
        active
          ? "bg-primary text-primary-foreground"
          : cn("group-hover:bg-muted", past ? "text-foreground" : "text-muted-foreground"),
      )}
    >
      {String(dayOf(day)).padStart(2, "0")}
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
            "h-7 scroll-mt-16 scroll-ml-[calc(var(--name-w)+1rem)]",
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

const ADULT_COL = "w-18 min-w-18 max-w-18";
/** Divisão pontilhada no alto: lançamentos da mesma data leem como um dia só. */
const DOTTED_TOP = "bg-[linear-gradient(90deg,var(--grid)_50%,transparent_50%)] bg-[length:4px_1px] bg-top bg-repeat-x";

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
  /** Editor: muda a ordem dos lançamentos de uma mesma data (arrastar a alça do rótulo, ou setas nela). */
  onMoveSession?: (id: string, target: string, place: "before" | "after") => void;
}) {
  const single = !!rect && rect.r0 === rect.r1 && rect.c0 === rect.c1;
  // atividades realizadas: lançamentos já passados (os futuros ainda podem não acontecer)
  const held = columns.filter((col) => col.past).length;
  const months = useMemo(() => spans(columns.map((col) => monthOf(col.day))), [columns]);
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
      return col ? `${longDay(col.day)}${col.label ? ` ${col.label}` : " sem rótulo"}` : key;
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
        <col />
      </colgroup>
      <thead className="sticky top-0 z-20 bg-card">
        <tr>
          <th
            rowSpan={3}
            colSpan={3}
            className="sticky left-0 z-30 border-0 bg-card px-3 py-0 text-left align-bottom shadow-[inset_-2px_0_0_var(--grid-strong),inset_0_-2px_0_var(--grid-strong)]"
          >
            <span className="block pb-1 text-xs font-normal tracking-normal text-muted-foreground normal-case">
              <strong className="num font-semibold text-foreground">{held}</strong>{" "}
              {held === 1 ? "atividade realizada" : "atividades realizadas"}
            </span>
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
          <th
            rowSpan={3}
            scope="col"
            title="Presentes no lançamento: SIM sobre SIM + NÃO"
            className="sticky right-0 z-30 w-18 max-w-18 min-w-18 border-0 bg-card px-1 py-0 pb-2 text-center align-bottom text-[11px] font-semibold tracking-wide text-muted-foreground uppercase shadow-[inset_2px_0_0_var(--grid-strong),inset_0_-2px_0_var(--grid-strong)]"
          >
            Presentes
          </th>
        </tr>
        <tr>
          {flat.map((f, r) => {
            const isActive = single && r === active?.r;
            return (
              <th
                key={f.row.key}
                scope="col"
                title={f.row.fullName}
                className={cn(
                  "h-7 border-0 bg-card px-1 py-0 text-center text-xs font-semibold tracking-normal normal-case",
                  ADULT_COL,
                )}
                style={{ boxShadow: `${left(r)}, inset 0 -1px 0 var(--grid)` }}
              >
                <span
                  className={cn(
                    "inline-block max-w-full truncate rounded-full px-1.5 py-0.5 transition-colors",
                    isActive ? "bg-primary text-primary-foreground" : "text-foreground",
                  )}
                >
                  {f.row.name}
                </span>
              </th>
            );
          })}
        </tr>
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
      </thead>
      <tbody>
        {columns.map((col, c) => {
          const span = monthAt.get(c);
          const sameDay = !col.firstOfDay;
          const rowActive = !!rect && rect.c0 === rect.c1 && c === rect.c0;
          // linha de cima: forte no começo do mês, pontilhada entre lançamentos da mesma data
          const dropPlace = drag.dropFor(col.key);
          const top =
            dropPlace === "before"
              ? "inset 0 2px 0 var(--color-primary)"
              : dropPlace === "after"
                ? "inset 0 -2px 0 var(--color-primary)"
                : col.monthStart
                  ? "inset 0 2px 0 var(--grid-strong)"
                  : sameDay
                    ? "inset 0 0 0 transparent"
                    : "inset 0 1px 0 var(--grid)";
          const movable = !!onMoveSession && (perDay.get(col.day) ?? 0) > 1;
          const dotted = sameDay && !col.monthStart ? DOTTED_TOP : undefined;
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
                  className={cn(
                    sticky,
                    "left-0 w-8 max-w-8 min-w-8 p-0 align-middle text-xs font-bold tracking-wide text-foreground uppercase",
                    "shadow-[inset_0_2px_0_var(--grid-strong)]",
                  )}
                >
                  <span className="mx-auto block w-fit rotate-180 [writing-mode:vertical-rl]">
                    {MONTH_LONG[monthOf(col.day)]}
                  </span>
                </th>
              )}
              <th
                scope="row"
                data-cell={`s:${c}`}
                className={cn(sticky, "left-8 h-9 w-12 max-w-12 min-w-12 p-0 text-center", dotted)}
                style={{ boxShadow: top }}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={selectRow}
                  title={`${longDay(col.day)}. Clique para selecionar o lançamento; clique direito para mais ações.`}
                  className="group flex h-full w-full items-center justify-center"
                >
                  <span className="sr-only">{longDay(col.day)}</span>
                  <DayNumber day={col.day} active={rowActive} past={col.past} large />
                </button>
              </th>
              <th
                data-cell={`s:${c}`}
                className={cn(sticky, "left-20 w-36 max-w-36 min-w-36 p-0 text-left", dotted)}
                style={{ boxShadow: `inset -2px 0 0 var(--grid-strong), ${top}` }}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={selectRow}
                  className={cn(
                    "flex h-full w-full items-center px-2 text-left text-[11px] leading-tight font-semibold tracking-wide uppercase",
                    rowActive ? "text-primary" : "text-foreground hover:text-primary",
                  )}
                >
                  <span className="line-clamp-2">{col.label ?? ""}</span>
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
                  className={cn("h-9 scroll-mt-24 scroll-ml-56", ADULT_COL, dotted)}
                  shadow={`${left(r)}, ${top}`}
                />
              ))}
              <SessionTotal marks={flat.map((_, r) => state[r][c].mark)} top={top} dotted={dotted} />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Total de um lançamento (adultos): quantos SIM entre os SIM + NÃO, preso à direita. */
function SessionTotal({ marks, top, dotted }: { marks: (AnyMark | null)[]; top: string; dotted?: string }) {
  const { present, counted } = attendanceTotals(marks);
  return (
    <td
      className={cn(
        "sticky right-0 z-10 w-18 max-w-18 min-w-18 border-0 bg-card px-1 py-0 text-center num text-xs tabular-nums",
        dotted,
      )}
      style={{ boxShadow: `inset 2px 0 0 var(--grid-strong), ${top}` }}
    >
      {counted ? (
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

function cellLabel(row: GridRow, col: GridColumn, value: CellState, derived: boolean, off: boolean) {
  const what = off
    ? "sem atividade"
    : value.mark
      ? MARK_LABELS[value.mark]
      : derived
        ? "fora do período"
        : row.percent !== undefined
          ? "a confirmar"
          : "sem marca";
  return `${row.name}, ${longDay(col.day)}${col.label ? ` ${col.label}` : ""}: ${what}${value.review ? ", para revisar" : ""}`;
}

/** Barra acima da grade: a célula ativa por extenso (ou o tamanho da seleção), o estado da gravação e as ações. */
/** Teclas das marcas, como teclas (O F J ? –; S N –). */
function MarkKeys({ kind }: { kind: GridKind }) {
  const keys = kind === "jovens" ? ["O", "F", "J", "?", "–"] : ["S", "N", "–"];
  return (
    <span className="inline-flex gap-0.5 align-middle">
      {keys.map((key) => (
        <kbd
          key={key}
          className="inline-flex h-4 min-w-4 items-center justify-center rounded-[3px] px-1 font-sans text-[11px] font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--color-border)]"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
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
}) {
  let text: React.ReactNode = canEdit ? "Clique numa célula e digite a marca" : "Seu acesso é de Consulta: só vê.";
  let hint: React.ReactNode = canEdit ? (
    <>
      <MarkKeys kind={kind} />{" "}
      {kind === "jovens" ? "· clique no sábado para selecionar a coluna" : "· clique na data para editar a atividade"}
    </>
  ) : null;
  if (active && rect && flat[active.r]) {
    const many = rect.r0 !== rect.r1 || rect.c0 !== rect.c1;
    const people = rect.r1 - rect.r0 + 1;
    const dates = rect.c1 - rect.c0 + 1;
    if (columnSelected) {
      text = (
        <>
          <strong className="num font-semibold">{longDay(columns[rect.c0].day)}</strong> · {people}{" "}
          {people === 1 ? "pessoa" : "pessoas"}
        </>
      );
      hint = canEdit ? <>digite a marca para todas, ou:</> : null;
    } else if (many) {
      text = (
        <>
          <strong className="font-semibold">{people * dates} células</strong> · {people}{" "}
          {people === 1 ? "pessoa" : "pessoas"} × {dates}{" "}
          {dates === 1 ? (kind === "jovens" ? "sábado" : "lançamento") : kind === "jovens" ? "sábados" : "lançamentos"}
        </>
      );
      hint = canEdit ? (
        <>
          digite <MarkKeys kind={kind} /> para todas, ou:
        </>
      ) : null;
    } else {
      const f = flat[active.r];
      const col = columns[active.c];
      const data = f.row.cells[active.c];
      const value = state[active.r][active.c];
      const what = data.off
        ? "Sem atividade"
        : value.mark
          ? MARK_LABELS[value.mark]
          : data.derived
            ? "Fora do período"
            : kind === "adultos"
              ? "A confirmar"
              : "Sem marca";
      text = (
        <>
          <strong className="font-semibold">{f.row.fullName}</strong>
          <span className="text-muted-foreground"> · {data.originName ?? f.group.title} · </span>
          <span className="num">{longDay(col.day)}</span>
          {col.label && <strong className="font-semibold"> · {col.label}</strong>}
          <span className="text-muted-foreground"> · </span>
          {what}
          {value.review && <span className="text-primary"> · para revisar</span>}
        </>
      );
      hint = canEdit && !data.off ? <MarkKeys kind={kind} /> : null;
    }
  }
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b px-3 py-1.5 text-xs">
      <p className="m-0 min-w-0 truncate py-0.5" aria-live="polite">
        {text}
        {hint && <span className="text-muted-foreground"> · {hint}</span>}
      </p>
      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
      {/* avisos que filtram a grade: sempre à direita, no mesmo lugar */}
      {specials && <div className="ml-auto flex flex-wrap items-center gap-1.5">{specials}</div>}
      <span className={cn("w-16 shrink-0 text-right text-muted-foreground", !specials && "ml-auto")} role="status">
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
  const ok = await confirmAction({
    title: `Excluir o lançamento de ${longDay(column.day)}${column.label ? ` (${column.label})` : ""}?`,
    description: "As marcas desse lançamento também são apagadas.",
    confirmLabel: "Excluir",
    destructive: true,
  });
  if (ok)
    void track(
      () => deleteSession(column.key),
      () => undefined,
    );
}

/**
 * Ações da seleção. Com a coluna de um lançamento de adultos selecionada (`column`), primeiro a atividade (rótulo,
 * com nome visível), "Outro nesta data", depois as ações comuns (`children`) e "Excluir" por último, separado.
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
      () => saveSession(column.key, column.day, label),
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
          aria-description={`Rótulo do lançamento de ${longDay(column.day)}`}
          className="w-40"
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
      <Button variant="outline" onClick={() => addSessionOn(track, column)}>
        Outro nesta data
      </Button>
      {children}
      <span className="mx-1 h-4 w-px bg-border" aria-hidden />
      <Button variant="ghost" className="text-destructive" onClick={() => void confirmDeleteSession(track, column)}>
        Excluir
      </Button>
    </>
  );
}

function Legend({ kind }: { kind: GridKind }) {
  const marks = (kind === "jovens" ? YOUTH_MARKS : ADULT_MARKS) as readonly AnyMark[];
  const keyOf = (mark: AnyMark) =>
    Object.entries(kind === "jovens" ? YOUTH_KEYS : ADULT_KEYS)
      .filter(([, m]) => m === mark)
      .map(([k]) => k.toUpperCase())
      .join(" ou ");
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t px-3 py-2 text-[11px] text-muted-foreground">
      {marks.map((mark) => (
        <span key={mark} className="inline-flex items-center gap-1.5">
          <span
            className={cn("inline-flex h-5 w-8 items-center justify-center rounded-sm font-semibold", MARK_TONE[mark])}
          >
            {MARK_TEXT[mark]}
          </span>
          {MARK_LABELS[mark]} <kbd className="font-sans text-[11px]">({keyOf(mark)})</kbd>
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex h-5 w-8 items-center justify-center">
          <span className="block size-1 rounded-full bg-border" />
        </span>
        {kind === "adultos" ? "A confirmar (sem marca)" : "Sem marca"}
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
      <span>Delete limpa · Shift+setas ou arrastar seleciona</span>
    </div>
  );
}
