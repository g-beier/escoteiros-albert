"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { IconCheck, IconChevronDown } from "@tabler/icons-react";

export type ModuleOption = {
  app: string;
  label: string;
  href: string;
  current: boolean;
};

/**
 * Seletor de módulo ao lado do logo: o nome do módulo atual é um botão ("Financeiro ▾") que abre o menu com o
 * Início e os módulos que a pessoa vê, o atual marcado. Igual com mouse, toque e teclado: abre no clique, o foco
 * vai para o item atual, Esc ou clicar fora fecha, e navegar fecha.
 */
export function ModuleSwitcher({ label, options }: { label: string; options: ModuleOption[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const menu = ref.current?.querySelector<HTMLElement>(".geas-brand__menu");
    (menu?.querySelector<HTMLElement>('[aria-current="page"]') ?? menu?.querySelector<HTMLElement>("a"))?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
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
      className="geas-brand__apps"
      data-open={open || undefined}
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
        className="geas-brand__static"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${label}: trocar de módulo`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="geas-brand__label">{label}</span>
        <IconChevronDown size={14} stroke={2.5} aria-hidden />
      </button>
      {open && (
        <nav id={menuId} className="geas-brand__menu" aria-label="Módulos">
          {options.map((option, index) => (
            <Fragment key={option.app}>
              {/* Início separado dos módulos. */}
              {index === 1 && options[0].app === "gestao" && <hr />}
              <a href={option.href} aria-current={option.current ? "page" : undefined} onClick={() => setOpen(false)}>
                {option.label}
                {option.current && <IconCheck size={16} aria-hidden />}
              </a>
            </Fragment>
          ))}
        </nav>
      )}
    </div>
  );
}
