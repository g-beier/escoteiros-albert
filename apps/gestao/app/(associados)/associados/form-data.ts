import { InputError } from "@/lib/action";
import { isKinship, kinshipNoteError, type Kinship } from "@/lib/associates/relatives";

// Leitura dos campos dos formulários do Associados (usada pelas Server Actions do módulo): texto, id, data e notas,
// com mensagens em português (InputError).

export const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
export const optional = (data: FormData, key: string) => text(data, key) || null;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function parseId(value: string) {
  if (!UUID.test(value)) throw new InputError("Registro inválido. Recarregue a página.");
  return value;
}
export function id(data: FormData, key: string) {
  return parseId(text(data, key));
}
export const ids = (data: FormData, key: string) => [
  ...new Set(data.getAll(key).map((value) => parseId(String(value)))),
];
export const optionalId = (data: FormData, key: string) => (text(data, key) ? id(data, key) : null);
export function date(data: FormData, key: string, label: string, required: true): string;
export function date(data: FormData, key: string, label: string, required?: false): string | null;
export function date(data: FormData, key: string, label: string, required = false) {
  const value = text(data, key);
  if (!value) {
    if (required) throw new InputError(`Informe ${label}.`, key);
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)))
    throw new InputError(`Confira ${label}.`, key);
  return value;
}
export function notes(data: FormData, key = "notes", max = 500, label = "Observações") {
  const value = optional(data, key);
  if (value && value.length > max)
    throw new InputError(`${label}: no máximo ${max.toLocaleString("pt-BR")} caracteres.`, key);
  return value;
}

export type FamilyRow = {
  relativeId: string | null;
  /** Associado do grupo que é o familiar (valor `a:<id>` no seletor de existentes). */
  relativeAssociateId: string | null;
  name: string | null;
  kinship: Kinship;
  kinshipNote: string | null;
  legal: boolean;
  financial: boolean;
};

/**
 * Familiares informados no cadastro novo (`familyRow` = número de cada linha): vínculo a um familiar existente ou
 * nome de um novo, parentesco, legal e o responsável financeiro (um só: `familyFinancial` = a linha).
 */
export function familyRows(formData: FormData): FamilyRow[] {
  return [...new Set(formData.getAll("familyRow").map(String))].map((row) => {
    if (!/^\d{1,6}$/.test(row)) throw new InputError("Confira os familiares informados.");
    const kinship = text(formData, `familyKinship${row}`);
    if (!isKinship(kinship)) throw new InputError("Escolha o parentesco.");
    const kinshipNote = notes(formData, `familyOther${row}`, 60);
    const error = kinshipNoteError(kinship, kinshipNote);
    if (error) throw new InputError(error);
    // o seletor de existentes traz familiares (id) e associados do grupo (`a:<id>`)
    const existing = text(formData, `familyExisting${row}`);
    const asAssociate = existing.startsWith("a:");
    const existingId = asAssociate ? existing.slice(2) : existing;
    if (existingId && !UUID.test(existingId)) throw new InputError("Confira o familiar escolhido.");
    const relativeId = existingId && !asAssociate ? existingId : null;
    const relativeAssociateId = existingId && asAssociate ? existingId : null;
    const relativeName = notes(formData, `familyName${row}`, 120);
    if (!existingId && (!relativeName || relativeName.length < 2))
      throw new InputError("Informe o nome do familiar ou vincule um cadastro existente.");
    if (existingId && relativeName)
      throw new InputError("Escolha um familiar existente ou preencha o nome de um novo familiar.");
    return {
      relativeId,
      relativeAssociateId,
      name: relativeName,
      kinship,
      kinshipNote,
      legal: text(formData, `familyLegal${row}`) === "on",
      financial: text(formData, "familyFinancial") === row,
    };
  });
}
