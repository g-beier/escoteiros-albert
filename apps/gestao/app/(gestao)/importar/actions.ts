"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction, zodInputError } from "@/lib/action";
import { todayISO } from "@/lib/associates/model";
import { FILHOTES_ENABLED } from "@/lib/features";
import { MODULE_NAMES, fileSpec, type Module } from "@/lib/import/contract";
import { planBatch, planTotals } from "@/lib/import/plan";
import { readImportFile, type ReadFile } from "@/lib/import/read";
import * as imports from "@/lib/server/import";
import { memberOrError, type Member } from "@/lib/server/session";

const filesSchema = z
  .array(
    z.object({
      name: z.string().max(200),
      text: z.string().max(20_000_000),
      corrections: z
        .record(z.string().regex(/^[1-9]\d{0,7}$/), z.record(z.string().max(40), z.string().max(120)))
        .optional(),
    }),
  )
  .min(1, "Escolha um arquivo.")
  .max(40, "No máximo 40 arquivos por envio.");

const sectionChoicesSchema = z.record(
  z.string().max(120),
  z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("new"), name: z.string().max(60) }),
    z.object({ kind: z.literal("existing"), id: z.uuid() }),
  ]),
);
const categoryChoicesSchema = z.record(z.string().max(200), z.uuid());
/**
 * Conciliação dos responsáveis de acoes.csv: pedaço do texto (`nameKey`) → `r:<área>`, `a:<adulto>`, `s:servico`,
 * `n:<sigla>` (área criada no lote), a definir.
 */
const responsibleChoicesSchema = z.record(
  z.string().max(300),
  z.object({
    refs: z.array(z.string().regex(/^(?:[ra]:[0-9a-f-]{36}|s:servico|n:[^\s].{0,39})$/iu)).max(20),
    pending: z.boolean(),
  }),
);

const canImport = (member: Member, module: Module) =>
  module === "associados"
    ? member.associates.canReview
    : module === "inventario"
      ? member.inventory.canReview
      : module === "acoes"
        ? member.tasks.canReview
        : member.finance.canAdmin;

/**
 * Grava um envio de CSVs (docs/importacao.md). O servidor lê e planeja de novo contra o estado atual (a pré-visualização
 * do navegador é só para conferir) e manda as linhas novas e alteradas para `import_batch`, numa transação só.
 */
export async function importFiles(
  input: unknown,
  choicesInput: unknown = {},
  categoryInput: unknown = {},
  responsibleInput: unknown = {},
): Promise<ActionResult> {
  return runAction(memberOrError, async (member) => {
    const parsed = filesSchema.safeParse(input);
    if (!parsed.success) throw zodInputError(parsed.error, "Arquivos inválidos.");
    const sectionChoices = sectionChoicesSchema.safeParse(choicesInput);
    if (!sectionChoices.success) throw zodInputError(sectionChoices.error, "Confira as escolhas de seção.");
    const categoryChoices = categoryChoicesSchema.safeParse(categoryInput);
    if (!categoryChoices.success)
      throw zodInputError(categoryChoices.error, "Confira as correspondências de rubricas.");
    const responsibleChoices = responsibleChoicesSchema.safeParse(responsibleInput);
    if (!responsibleChoices.success)
      throw zodInputError(responsibleChoices.error, "Confira os vínculos dos responsáveis.");
    const files: ReadFile[] = [];
    for (const { name, text, corrections } of parsed.data) {
      const read = readImportFile(name, text, undefined, corrections);
      if (read.error || !read.file)
        throw new InputError(read.error ?? `${name}: não foi possível ler. Confira se é um CSV do contrato.`);
      const spec = fileSpec(read.file.kind);
      if (!canImport(member, spec.module))
        throw new InputError(
          `${name}: só ${spec.module === "financeiro" ? "administradores" : "editores"} ${spec.module === "acoes" ? "das" : "do"} ${MODULE_NAMES[spec.module]} importam ${spec.file}.`,
        );
      files.push(read.file);
    }
    const state = await imports.state(member.db, member.groupId);
    if (member.tasks.canReview) state.tasks = await imports.tasksState(member.db, member.groupId);
    const plan = planBatch(files, state, {
      filhotes: FILHOTES_ENABLED,
      today: todayISO(),
      sectionChoices: sectionChoices.data,
      categoryChoices: categoryChoices.data,
      responsibleChoices: responsibleChoices.data,
    });
    if (plan.errors.length) throw new InputError(plan.errors.join(" "));
    const sent = plan.files.reduce((sum, file) => sum + file.payload.length, 0);
    if (!sent && !plan.responsibleAliases.length) return "Nada a gravar: tudo já está igual no app.";
    await imports.save(member.db, member.groupId, plan.files, plan.responsibleAliases);
    revalidatePath("/", "layout");
    const parts = plan.files.map((file) => {
      const totals = planTotals(file);
      const done = [totals.nova && `${totals.nova} novas`, totals.atualiza && `${totals.atualiza} atualizadas`]
        .filter(Boolean)
        .join(", ");
      const skipped = totals.erro ? ` (${totals.erro} com erro ficaram de fora)` : "";
      return `${fileSpec(file.kind).file}: ${done || "sem mudança"}${skipped}`;
    });
    const aliases = plan.responsibleAliases.length
      ? `; ${plan.responsibleAliases.length} ${plan.responsibleAliases.length === 1 ? "vínculo de responsável guardado" : "vínculos de responsáveis guardados"}`
      : "";
    return `Importado. ${parts.join("; ")}${aliases}.`;
  });
}
