"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconCheck } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";

/**
 * Assistente em passos (desligamento e inscrição no Associados): um passo por vez, os anteriores marcados como
 * feitos. Só a apresentação: quem usa guarda o passo atual e decide quando avançar. Uma linha compacta em qualquer
 * largura: só o passo atual mostra o nome; os anteriores são ✓ e os próximos o número, quase colados (o nome de cada
 * um fica no `title` e para o leitor de tela).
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
    <nav aria-label={label}>
      <ol className="m-0 flex list-none flex-wrap items-center gap-y-2 p-0">
        {steps.map((step, i) => {
          const done = i < index;
          const active = i === index;
          return (
            <li key={step.id} aria-current={active ? "step" : undefined} className="flex items-center">
              {i > 0 && <span aria-hidden className={cn("h-px w-2 sm:w-3", i <= index ? "bg-primary" : "bg-border")} />}
              <span
                title={active ? undefined : step.label}
                className={cn(
                  "flex items-center gap-2 rounded-full",
                  active && "bg-brand-purple-soft py-0.5 pr-3 pl-0.5",
                )}
              >
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full border num text-xs font-semibold sm:size-7",
                    done && "border-primary bg-primary text-primary-foreground",
                    active && "border-primary bg-background text-primary",
                    !done && !active && "bg-background text-muted-foreground",
                  )}
                >
                  {done ? <IconCheck className="size-3.5 sm:size-4" stroke={2.5} aria-hidden /> : i + 1}
                </span>
                {active ? (
                  <span className="text-sm font-semibold whitespace-nowrap">
                    {step.label}
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {i + 1} de {steps.length}
                    </span>
                  </span>
                ) : (
                  <span className="sr-only">
                    {step.label}
                    {done ? " (feito)" : ""}
                  </span>
                )}
              </span>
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
