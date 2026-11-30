"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

export type ModuleOption = {
  app: string;
  label: string;
  href: string;
  current: boolean;
  /** Deslocamento vertical da opção no leque do mouse, em px. */
  shift: number;
};

/**
 * Seletor de módulo ao lado do logo. Com mouse, passar o cursor abre o leque (só CSS). O rótulo é um botão:
 * pelo teclado ou no toque ele abre as mesmas opções (no toque, uma lista com alvos grandes) e o foco vai para
 * a primeira; Esc, clicar fora ou sair com Tab fecham.
 */
export function ModuleSwitcher({ label, options }: { label: string; options: ModuleOption[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    ref.current?.querySelector<HTMLElement>(".geas-brand__option")?.focus();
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
        if (open && !event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="geas-brand__static"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: trocar de módulo`}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </button>
      <nav id={listId} className="geas-brand__options" aria-label="Módulos" aria-hidden={!open || undefined}>
        {options.map((option) => (
          <a
            key={option.app}
            href={option.href}
            tabIndex={open ? undefined : -1}
            aria-current={option.current ? "page" : undefined}
            style={{ "--geas-brand-shift": `${option.shift}px` } as CSSProperties}
            className="geas-brand__option"
          >
            {option.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
