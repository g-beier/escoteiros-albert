"use client";

import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@geas/ui/lib/utils";
import { clampNameWidth, NAME_WIDTH, NAME_WIDTH_COOKIES, type NameWidthKey } from "@/lib/column-width";

const STEP = 16;
/** Folga além do nome mais largo (2rem). */
const SLACK = 32;

let canvas: HTMLCanvasElement | null = null;
/**
 * Largura que os nomes pedem: o maior texto marcado `data-name-fit` (medido com canvas na fonte de cada um, porque
 * as linhas fora da tela podem não ter layout, `content-visibility`) mais o padding da célula, mais 2rem.
 */
function contentMax(root: HTMLElement): number {
  const ctx = (canvas ??= document.createElement("canvas")).getContext("2d");
  if (!ctx) return NAME_WIDTH.max;
  let widest = 0;
  for (const el of root.querySelectorAll<HTMLElement>("[data-name-fit]")) {
    const style = getComputedStyle(el);
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const cell = el.closest<HTMLElement>("th, td");
    const pad = cell
      ? Number.parseFloat(getComputedStyle(cell).paddingLeft) + Number.parseFloat(getComputedStyle(cell).paddingRight)
      : 0;
    widest = Math.max(widest, ctx.measureText(el.textContent ?? "").width + pad);
  }
  return widest ? Math.max(NAME_WIDTH.min, Math.ceil(widest + SLACK)) : NAME_WIDTH.max;
}

/**
 * Alça na borda direita do cabeçalho da coluna de nomes (no máximo o nome mais largo + 2rem): arrastar muda a largura (variável `--name-w` do elemento
 * `[data-name-width]` mais próximo, a tabela), sem renderizar de novo; ←/→ com foco mudam de 16 em 16 px; duplo
 * clique volta ao padrão. A largura fica num cookie do aparelho (`NAME_WIDTH_COOKIES`), lido no servidor.
 */
export function ColumnResizer({ name, width, className }: { name: NameWidthKey; width: number; className?: string }) {
  const start = useRef<{ x: number; width: number; max: number } | null>(null);
  const self = useRef<HTMLDivElement>(null);

  const root = (el: HTMLElement) => el.closest<HTMLElement>("[data-name-width]");
  const widthOf = (el: HTMLElement) =>
    Number.parseFloat(getComputedStyle(root(el) ?? el).getPropertyValue("--name-w")) || NAME_WIDTH.default;
  const apply = (el: HTMLElement, px: number, max = contentMax(root(el) ?? el)) => {
    const width = Math.min(clampNameWidth(px), max);
    root(el)?.style.setProperty("--name-w", `${width}px`);
    el.setAttribute("aria-valuenow", String(width));
    return width;
  };
  const save = (width: number) => {
    document.cookie = `${NAME_WIDTH_COOKIES[name]}=${width}; path=/associados; max-age=31536000; samesite=lax`;
  };

  // largura guardada maior do que os nomes pedem (outros nomes, outra tela): limita ao abrir, depois da fonte
  useLayoutEffect(() => {
    const el = self.current;
    if (!el) return;
    let live = true;
    void document.fonts.ready.then(() => {
      if (live && widthOf(el) > contentMax(root(el) ?? el)) apply(el, widthOf(el));
    });
    return () => {
      live = false;
    };
    // só ao montar: as larguras seguintes vêm da própria alça
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={self}
      role="separator"
      aria-orientation="vertical"
      aria-label="Largura da coluna de nomes"
      aria-valuemin={NAME_WIDTH.min}
      aria-valuemax={NAME_WIDTH.max}
      aria-valuenow={width}
      tabIndex={0}
      title="Arraste para mudar a largura; duplo clique volta ao padrão"
      className={cn(
        "group/resize absolute inset-y-0 -right-1.5 z-10 flex w-3 cursor-col-resize touch-none justify-center outline-none",
        className,
      )}
      onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        const el = event.currentTarget;
        start.current = { x: event.clientX, width: widthOf(el), max: contentMax(root(el) ?? el) };
      }}
      onPointerMove={(event) => {
        if (!start.current) return;
        apply(event.currentTarget, start.current.width + event.clientX - start.current.x, start.current.max);
      }}
      onPointerUp={(event) => {
        if (!start.current) return;
        save(apply(event.currentTarget, start.current.width + event.clientX - start.current.x, start.current.max));
        start.current = null;
      }}
      onPointerCancel={() => (start.current = null)}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => {
        event.stopPropagation();
        save(apply(event.currentTarget, NAME_WIDTH.default));
      }}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        event.stopPropagation();
        const el = event.currentTarget;
        save(apply(el, widthOf(el) + (event.key === "ArrowRight" ? STEP : -STEP)));
      }}
    >
      {/* traço que aparece ao passar o mouse, no foco e enquanto arrasta */}
      <span className="h-full w-0.5 rounded-full bg-primary opacity-0 transition-opacity group-hover/resize:opacity-60 group-focus-visible/resize:opacity-100 group-active/resize:opacity-100" />
    </div>
  );
}
