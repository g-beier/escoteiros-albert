"use client";

import { useId } from "react";
import { Label } from "@geas/ui/components/label";
import { cn } from "@geas/ui/lib/utils";
import { MultiPicker, responsibleOptions } from "@/components/tasks/fields";
import type { StateTasks } from "@/lib/import/state";
import { NEW_AREA_PREFIX, type ResponsibleChoice, type ResponsibleForm } from "@/lib/import/task-responsibles";

/** Valor da opção "A definir" no seletor (não é um responsável: marca o campo a definir). */
const PENDING = "pendente";

const STATUS_TEXT: Record<ResponsibleForm["status"], string> = {
  "sem-vinculo": "Sem vínculo: escolha as áreas e pessoas",
  sugerido: "Sugerido; confira",
  salvo: "Vínculo guardado antes",
  escolhido: "Escolhido agora",
};

/**
 * Conciliação dos responsáveis de acoes.csv: cada pedaço da coluna que o app não reconhece direto ("Giba", "DRI",
 * "Chefia da Alcateia") ganha áreas, adultos, a seção de serviço, uma área nova com esse nome ou "a definir". A escolha
 * vale para todas as linhas com o mesmo pedaço e fica guardada no grupo para as próximas importações.
 */
export function ImportResponsibleMapping({
  forms,
  tasks,
  disabled,
  onChange,
}: {
  forms: ResponsibleForm[];
  tasks: StateTasks;
  disabled: boolean;
  onChange: (key: string, choice: ResponsibleChoice | null) => void;
}) {
  const id = useId();
  if (!forms.length) return null;
  const base = [
    ...responsibleOptions(tasks.areas, tasks.adults),
    { value: PENDING, label: "A definir", detail: "Responsável a definir" },
  ];
  /** Cada pedaço pode virar uma área nova com o próprio nome (membros depois, em Configurações › Áreas). */
  const optionsFor = (source: string) => [
    { value: `${NEW_AREA_PREFIX}${source}`, label: `Criar área “${source}”`, detail: "Membros depois, em Áreas" },
    ...base,
  ];
  const missing = forms.filter((f) => f.status === "sem-vinculo");
  const blocked = new Set(missing.flatMap((f) => f.lines)).size;

  return (
    <details className="rounded-md border" open>
      <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">
        Responsáveis da planilha ({forms.length} {forms.length === 1 ? "nome" : "nomes"} a vincular)
      </summary>
      <p className="m-0 px-3 pb-2 text-xs text-muted-foreground">
        A coluna Responsável é lida em partes (“Giba e Gustav” = Giba, Gustav). Para cada nome que o app não reconhece,
        escolha áreas, pessoas, a seção de serviço (a de cada mês, pelo Plano do ano), “A definir” ou “Criar área”: a
        área é criada ao importar, com a sigla como nome, e os membros são escolhidos depois em Ações › Configurações ›
        Áreas. A escolha vale para todas as ações com o mesmo nome e fica guardada para as próximas importações.
      </p>
      {missing.length > 0 && (
        <p role="status" className="m-0 px-3 pb-2 text-xs font-medium text-destructive">
          {missing.length} {missing.length === 1 ? "nome sem vínculo" : "nomes sem vínculo"}: {blocked}{" "}
          {blocked === 1 ? "linha fica" : "linhas ficam"} de fora até vincular.
        </p>
      )}
      {forms.map((form, index) => {
        const fieldId = `${id}-${index}`;
        const value = [...form.refs, ...(form.pending ? [PENDING] : [])];
        return (
          <div
            key={form.key}
            className={cn(
              "grid gap-2 border-t px-3 py-2 sm:grid-cols-2 sm:items-center",
              form.status === "sem-vinculo" && "bg-destructive/5",
            )}
          >
            <div className="grid gap-0.5">
              <Label htmlFor={fieldId}>
                <span className="sr-only">Responsáveis para </span>
                {form.source}
              </Label>
              <span
                className={cn(
                  "text-xs",
                  form.status === "sem-vinculo" ? "font-medium text-destructive" : "text-muted-foreground",
                )}
              >
                {form.lines.length} {form.lines.length === 1 ? "ação" : "ações"} · {STATUS_TEXT[form.status]}
                {form.refs.some((ref) => ref.startsWith(NEW_AREA_PREFIX)) &&
                  " · a área nova é criada ao importar (membros depois, em Áreas)"}
              </span>
            </div>
            <fieldset disabled={disabled} className="m-0 min-w-0 border-0 p-0">
              <MultiPicker
                id={fieldId}
                name={`responsavel-${index}`}
                options={optionsFor(form.source)}
                defaultValue={value}
                placeholder="Buscar área ou pessoa…"
                onChange={(values) => {
                  const refs = values.filter((v) => v !== PENDING);
                  const pending = values.includes(PENDING);
                  onChange(form.key, refs.length || pending ? { refs, pending } : null);
                }}
              />
            </fieldset>
          </div>
        );
      })}
    </details>
  );
}
