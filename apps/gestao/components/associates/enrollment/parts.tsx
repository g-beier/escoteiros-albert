"use client";

import { Children, type ReactNode } from "react";
import { IconMessageCircle } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Checkbox } from "@geas/ui/components/checkbox";
import {
  Field as ChoiceField,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@geas/ui/components/field";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@geas/ui/components/radio-group";
import { cn } from "@geas/ui/lib/utils";
import { enrollmentRoleLabels, type EnrollmentCheck, type EnrollmentRole } from "@/lib/associates/enrollment";

// Peças dos assistentes do POP 01 e do POP 03: falas (o que dizer ou combinar), itens a assinalar com quem conduz, e a referência
// ao POP. Usadas antes de gravar (estado na tela) e depois (cada item salvo na hora).

/** "Itens 1 e 3 do POP 01" e quem conduz. */
export function StepMeta({
  pop,
  roles,
  code = "POP 01",
}: {
  pop: string;
  roles: readonly EnrollmentRole[];
  code?: string;
}) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span>
        {pop} do {code}
      </span>
      <span aria-hidden>·</span>
      {roles.map((role) => (
        <RoleBadge key={role} role={role} />
      ))}
    </span>
  );
}

export function RoleBadge({ role }: { role: EnrollmentRole }) {
  return (
    <Badge variant="muted" size="md" title={`Conduz: ${enrollmentRoleLabels[role]}`}>
      {enrollmentRoleLabels[role]}
    </Badge>
  );
}

/**
 * Corpo de um passo. No desktop, duas colunas: o que se preenche à esquerda e o roteiro (conversa + itens a
 * assinalar) à direita, fixo ao rolar; sem campos, conversa e itens lado a lado. No celular, uma coluna: conversa,
 * campos, itens.
 */
export function StepBody({
  speech,
  checks,
  children,
}: {
  speech: ReactNode;
  checks?: ReactNode;
  children?: ReactNode;
}) {
  const hasMain = Children.toArray(children).length > 0;
  if (!hasMain)
    return (
      <div className="grid items-start gap-x-8 gap-y-4 lg:grid-cols-2">
        {speech}
        {checks}
      </div>
    );
  return (
    // `children` pode não desenhar nada (ex.: StepExtras de um passo sem extras): a coluna vazia some e conversa e
    // itens ocupam a largura toda, lado a lado, como num passo sem conteúdo principal.
    <div className="group/step grid items-start gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] lg:has-[>[data-step-main]:empty]:grid-cols-2">
      <div data-step-main className="grid min-w-0 gap-4 empty:hidden">
        {children}
      </div>
      <aside
        aria-label="Roteiro do passo"
        className="contents lg:sticky lg:top-4 lg:row-span-2 lg:grid lg:gap-4 lg:group-has-[>[data-step-main]:empty]/step:contents"
      >
        <div className="order-first lg:order-none">{speech}</div>
        {checks}
      </aside>
    </div>
  );
}

/** Falas e conversas do passo, num bloco discreto antes dos itens. */
export function SpeechNotes({ items, title = "Conversa" }: { items: readonly string[]; title?: string }) {
  if (!items.length) return null;
  return (
    <section aria-label={title} className="grid gap-1.5 rounded-md bg-muted/60 p-3 text-sm">
      <p className="m-0 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase">
        <IconMessageCircle className="size-4" aria-hidden />
        {title}
      </p>
      <ul className="m-0 grid list-disc gap-1 pl-5 marker:text-muted-foreground">
        {items.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </section>
  );
}

/** Lista de itens a assinalar. */
export function CheckList({
  label,
  hideLabel = false,
  children,
}: {
  label: string;
  /** O título visível já está em volta (ex.: o nome do passo na Conclusão): o rótulo fica só para leitor de tela. */
  hideLabel?: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset className="m-0 grid gap-0 border-0 p-0">
      <legend className={hideLabel ? "sr-only" : "mb-1.5 text-xs font-semibold text-muted-foreground uppercase"}>
        {label}
      </legend>
      <ul className="m-0 grid list-none divide-y p-0">{children}</ul>
    </fieldset>
  );
}

/**
 * Um item: caixa, texto, quem conduz, explicação, observação opcional (quando marcado) e, depois de gravado, quem
 * assinalou e quando. `extra`: campo de data ligado ao item (prazo da ficha médica, data da acolhida).
 */
export function CheckRow({
  check,
  idPrefix,
  checked,
  onCheckedChange,
  note,
  onNoteChange,
  onNoteBlur,
  meta,
  extra,
  disabled,
}: {
  check: Pick<EnrollmentCheck, "key" | "label" | "role" | "hint" | "required" | "note">;
  idPrefix: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  note?: string;
  onNoteChange?: (note: string) => void;
  onNoteBlur?: () => void;
  meta?: ReactNode;
  extra?: ReactNode;
  disabled?: boolean;
}) {
  const id = `${idPrefix}-${check.key}`;
  return (
    <li className="grid gap-2 py-2.5">
      <div className="flex items-start gap-2.5">
        <Checkbox
          id={id}
          checked={checked}
          disabled={disabled}
          onCheckedChange={(value) => onCheckedChange(value === true)}
          className="mt-0.5 pointer-coarse:size-5"
          aria-describedby={check.hint ? `${id}-hint` : undefined}
        />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <Label htmlFor={id} className={cn("leading-snug", checked && "text-muted-foreground")}>
            <span>
              {check.label}
              {check.required && (
                <span className="text-destructive" title="Obrigatório para seguir">
                  {" "}
                  *
                </span>
              )}
            </span>
          </Label>
          {check.hint && (
            <p id={`${id}-hint`} className="m-0 text-xs text-muted-foreground">
              {check.hint}
            </p>
          )}
          {meta && <p className="m-0 text-xs text-muted-foreground">{meta}</p>}
        </div>
        <RoleBadge role={check.role} />
      </div>
      {check.note && checked && onNoteChange && (
        <div className="grid gap-1 pl-7">
          <Label htmlFor={`${id}-note`} className="text-xs">
            {check.note}
          </Label>
          <Input
            id={`${id}-note`}
            maxLength={200}
            value={note ?? ""}
            onChange={(event) => onNoteChange(event.target.value)}
            onBlur={onNoteBlur}
            disabled={disabled}
          />
        </div>
      )}
      {extra && <div className="pl-7">{extra}</div>}
    </li>
  );
}

export const GROUP_LABEL = "text-xs leading-none font-medium";

/** Escolha única em cartões, com a explicação de cada opção. */
export function ChoiceGroup({
  legend,
  value,
  onChange,
  options,
  columns,
}: {
  legend: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; title: string; hint: string }[];
  columns: 2 | 3;
}) {
  const slug = legend.toLowerCase().replace(/\W+/g, "-");
  return (
    <div className="grid gap-1.5">
      <span id={`${slug}-label`} className={GROUP_LABEL}>
        {legend}
      </span>
      <RadioGroup
        value={value}
        onValueChange={(next) => onChange(String(next))}
        className={cn("grid gap-2", columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}
        aria-labelledby={`${slug}-label`}
      >
        {options.map((option) => (
          <FieldLabel
            key={option.value}
            htmlFor={`${slug}-${option.value}`}
            className="has-data-checked:border-primary"
          >
            <ChoiceField orientation="horizontal">
              <FieldContent>
                <FieldTitle>{option.title}</FieldTitle>
                <FieldDescription>{option.hint}</FieldDescription>
              </FieldContent>
              <RadioGroupItem value={option.value} id={`${slug}-${option.value}`} />
            </ChoiceField>
          </FieldLabel>
        ))}
      </RadioGroup>
    </div>
  );
}
