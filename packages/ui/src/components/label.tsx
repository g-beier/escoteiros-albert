"use client";

import * as React from "react";
import { cn } from "@geas/ui/lib/utils";

const OPTIONAL = " (opcional)";

/**
 * Rótulo de um campo. Um formulário marca só a minoria, nunca os dois lados:
 * - poucos obrigatórios entre muitos opcionais: `required` nos obrigatórios (asterisco) e `RequiredNote` uma vez;
 * - quase tudo obrigatório: "(opcional)" no fim do texto dos opcionais, que aqui sai mais leve que o nome do campo.
 */
function Label({
  className,
  required = false,
  children,
  ...props
}: React.ComponentProps<"label"> & { required?: boolean }) {
  const optional = typeof children === "string" && children.endsWith(OPTIONAL);
  return (
    <label
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-xs/relaxed leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {optional ? (
        <span>
          {children.slice(0, -OPTIONAL.length)} <span className="font-normal text-muted-foreground">(opcional)</span>
        </span>
      ) : required ? (
        <span>
          {children}
          <RequiredMark />
        </span>
      ) : (
        children
      )}
    </label>
  );
}

/**
 * Asterisco dos obrigatórios. Roxo, e não vermelho: vermelho num formulário é erro ou despesa. Vem do CSS para não
 * entrar no texto do rótulo (o nome do campo para leitor de tela e testes); o `required` do controle diz o resto.
 * O texto alternativo vazio (`/ ''`) é preciso além do aria-hidden: com uma lista aberta, o rótulo inteiro fica oculto e
 * o navegador monta o nome do campo também com as partes ocultas ("Responsáveis*").
 * `leading-0`: maior que o rótulo, sem aumentar a linha; senão o campo ao lado, sem asterisco, fica mais alto.
 */
function RequiredMark() {
  return <span aria-hidden className="ml-0.5 text-sm leading-0 font-bold text-primary after:content-['*'_/_'']" />;
}

/** Legenda do asterisco, uma vez por formulário. */
function RequiredNote({ className }: { className?: string }) {
  return (
    <p className={cn("m-0 text-xs text-muted-foreground", className)}>
      <RequiredMark /> obrigatório
    </p>
  );
}

export { Label, RequiredNote };
