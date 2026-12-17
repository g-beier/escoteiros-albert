"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconCheck } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";

/**
 * Assistente em passos (desligamento no Associados; depois, os POPs): um passo por vez, os anteriores marcados como
 * feitos. Só a apresentação: quem usa guarda o passo atual e decide quando avançar. No celular, "Passo 2 de 5" com
 * barra; da `sm` em diante, todos os passos em linha.
 */
export type WizardStep = { id: string; label: string };

export function WizardSteps({
  steps,
  current,
  label = "Passos",
}: {
  steps: readonly WizardStep[];
  current: string;
  label?: string;
}) {
  const index = Math.max(
    0,
    steps.findIndex((step) => step.id === current),
  );
  return (
    <nav aria-label={label} className="grid gap-2">
      <div className="grid gap-1.5 sm:hidden">
        <p className="m-0 text-sm">
          <span className="text-muted-foreground">
            Passo {index + 1} de {steps.length} ·{" "}
          </span>
          <strong className="font-semibold">{steps[index]?.label}</strong>
        </p>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${((index + 1) / steps.length) * 100}%` }}
          />
        </div>
      </div>
      <ol className="m-0 hidden list-none items-center gap-2 p-0 sm:flex">
        {steps.map((step, i) => {
          const done = i < index;
          const active = i === index;
          return (
            <li
              key={step.id}
              aria-current={active ? "step" : undefined}
              className="flex min-w-0 flex-1 items-center gap-2 last:flex-none"
            >
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                  done && "border-primary bg-primary text-primary-foreground",
                  active && "border-primary text-primary",
                  !done && !active && "text-muted-foreground",
                )}
              >
                {done ? <IconCheck className="size-4" stroke={2.5} aria-label="feito" /> : i + 1}
              </span>
              <span
                className={cn(
                  "truncate text-sm",
                  active ? "font-semibold" : done ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {step.label}
              </span>
              {i < steps.length - 1 && (
                <span aria-hidden className={cn("h-px min-w-4 flex-1", done ? "bg-primary" : "bg-border")} />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * Corpo de um passo: título, explicação e o conteúdo, num cartão. `focusTitle`: ao aparecer, o foco vai para o título
 * (o botão que levou até aqui sumiu com o passo anterior; leitor de tela anuncia o passo novo). Ligue a partir da
 * primeira troca de passo, não na abertura da página.
 */
export function WizardPanel({
  title,
  description,
  children,
  className,
  focusTitle = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
  focusTitle?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusTitle) heading.current?.focus({ preventScroll: false });
    // só ao montar: cada passo é um painel novo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section className={cn("grid gap-4 surface p-4 sm:p-5", className)}>
      <header className="grid gap-1">
        <h2 ref={heading} tabIndex={-1} className="m-0 text-lg font-semibold text-balance outline-none">
          {title}
        </h2>
        {description && <div className="m-0 text-sm text-muted-foreground">{description}</div>}
      </header>
      {children}
    </section>
  );
}

/**
 * Botões do passo: o principal (`children`) à direita e primeiro no DOM (Enter e Ctrl+Enter acionam o primeiro
 * submit); "Voltar" (ou "Cancelar") à esquerda. No toque, 44 px de altura.
 */
export function WizardFooter({ back, children }: { back?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-row-reverse flex-wrap items-center justify-between gap-2 pointer-coarse:[&_[data-slot=button]]:h-11 pointer-coarse:[&_a]:h-11">
      <div className="flex flex-row-reverse flex-wrap items-center gap-2">{children}</div>
      {back}
    </div>
  );
}
