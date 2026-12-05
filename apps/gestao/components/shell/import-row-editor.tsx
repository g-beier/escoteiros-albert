import { useId, useState } from "react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import type { FileKind } from "@/lib/import/contract";
import { editableColumns, parseCell } from "@/lib/import/read";

export function ImportRowEditor({
  kind,
  original,
  correction,
  onSave,
  onCancel,
}: {
  kind: FileKind;
  original: Record<string, string>;
  correction?: Record<string, string>;
  onSave: (cells: Record<string, string>) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState({ ...original, ...correction });
  const columns = editableColumns(kind);
  const update = (key: string, value: string) => setDraft((current) => ({ ...current, [key]: value }));

  return (
    <form
      aria-label="Corrigir linha da importação"
      className="grid gap-3 px-3 py-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== original[key])));
      }}
    >
      {kind === "pessoas" && (
        <p className="m-0 text-xs text-muted-foreground">
          Se mudar o nome, confira também as linhas dos outros arquivos que citam essa pessoa.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {columns.map((column) => {
          const fieldId = `${id}-${column.key}`;
          const label = column.header[0]!.toUpperCase() + column.header.slice(1);
          const value = draft[column.key] ?? "";
          return (
            <div key={column.key} className="grid min-w-0 gap-1.5">
              <Label htmlFor={fieldId}>{label}</Label>
              {column.type.kind === "lista" ? (
                <OptionSelect
                  id={fieldId}
                  value={String(parseCell(column, value).value ?? "")}
                  options={column.type.choices.map(({ label, value }) => ({ label, value }))}
                  onValueChange={(next) => update(column.key, next)}
                />
              ) : (
                <Input
                  id={fieldId}
                  value={value}
                  maxLength={column.type.kind === "texto" ? column.type.max : undefined}
                  onChange={(event) => update(column.key, event.target.value)}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" type="submit">
          Aplicar à prévia
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        {correction && (
          <Button size="sm" type="button" variant="ghost" onClick={() => onSave({})}>
            Restaurar valores do CSV
          </Button>
        )}
      </div>
    </form>
  );
}
