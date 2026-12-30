"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { cn } from "@geas/ui/lib/utils";

/**
 * Botão do cabeçalho que abre um painel na largura da tela, logo abaixo da barra (Menu, Buscar), ou, com `floating`,
 * um menu preso ao botão, sem escurecer a página (conta). Igual com mouse,
 * toque e teclado: abre e fecha no clique; Esc, clicar fora, sair com Tab ou navegar fecha. O painel vem logo depois
 * do botão no DOM, então o Tab entra nele. O conteúdo só existe aberto.
 */
export function HeaderPanel({
  className,
  buttonClassName,
  panelClassName = "geas-header__panel",
  floating = false,
  label,
  title,
  button,
  onOpen,
  children,
}: {
  className?: string;
  buttonClassName?: string;
  panelClassName?: string;
  floating?: boolean;
  /** Nome para leitor de tela, quando o do botão não basta (some no celular). */
  label?: string;
  title?: string;
  button: (open: boolean) => ReactNode;
  onOpen?: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrimRoot, setScrimRoot] = useState<Element | null>(null);
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      // quem está dentro (a lista da busca) pode usar o Esc antes
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className={cn("geas-header__disclosure", className)}
      onBlur={(event) => {
        // fecha só quando o foco vai para outro elemento fora (Tab). Sem destino (`relatedTarget` null) não: no
        // Safari do iPhone tocar num link não lhe dá foco, o item focado perde o foco sem destino e fechar aqui
        // desmontava o link antes do clique (o menu abria e nada navegava). Toque fora fecha pelo `pointerdown`.
        const next = event.relatedTarget as Node | null;
        if (open && next && !event.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={label}
        title={title}
        onClick={(event) => {
          if (!open) {
            // página com camada própria (o Calendário): no <body>, o véu cobriria também o cabeçalho e o painel
            setScrimRoot(event.currentTarget.closest("[data-scrim-root]") ?? document.body);
            onOpen?.();
          }
          setOpen(!open);
        }}
      >
        {button(open)}
      </button>
      {open && (
        <>
          <div id={panelId} className={panelClassName}>
            {children(() => setOpen(false))}
          </div>
          {!floating && scrimRoot && createPortal(<div className="geas-header__scrim" aria-hidden />, scrimRoot)}
        </>
      )}
    </div>
  );
}
