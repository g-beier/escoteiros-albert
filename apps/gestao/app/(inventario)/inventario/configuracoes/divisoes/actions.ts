"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { isFillColor } from "@geas/ui/lib/fill-colors";
import type { DropPlace } from "@/lib/inventory/locations";
import * as locations from "@/lib/server/inventory/locations";
import { permissionOrError } from "@/lib/server/session";

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
const managerOnly = () => permissionOrError("inventario:configurar", "Você não tem permissão para mudar as divisões.");

/** Cria (sem `id`) ou edita uma divisão: nome, descrição e divisão superior (vazio = raiz). */
export async function saveLocation(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(managerOnly, async ({ db, groupId }) => {
    const id = text(formData, "id") || null;
    const color = text(formData, "color");
    if (color && !isFillColor(color)) throw new InputError("Escolha uma das cores da lista.");
    const saved = await locations.save(db, groupId, {
      id,
      parentId: text(formData, "parentId") || null,
      name: text(formData, "name"),
      description: text(formData, "description") || null,
    });
    await locations.setColor(db, saved, isFillColor(color) ? color : null);
    revalidatePath("/inventario/configuracoes/divisoes");
    return id ? "Divisão salva." : "Divisão cadastrada.";
  });
}

/** Inativa ou reativa a divisão, mantendo nome, descrição e posição na árvore. */
export async function setLocationActive(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(managerOnly, async ({ db, groupId }) => {
    const active = text(formData, "active") === "true";
    const name = await locations.setActive(db, groupId, text(formData, "id"), active);
    revalidatePath("/inventario/configuracoes/divisoes");
    return active ? { success: `${name} reativada.` } : { success: `${name} inativada.`, tone: "neutral" };
  });
}

/** Inativa ou reativa (chamada direta, do menu da linha). */
export async function toggleLocation(id: string, active: boolean): Promise<ActionResult> {
  const data = new FormData();
  data.set("id", id);
  data.set("active", String(active));
  return setLocationActive({}, data);
}

/** Exclui uma divisão sem subdivisões que nunca guardou material. */
export async function deleteLocation(id: string): Promise<ActionResult> {
  return runAction(managerOnly, async ({ db }) => {
    await locations.remove(db, id);
    revalidatePath("/inventario/configuracoes/divisoes");
    revalidatePath("/inventario/materiais");
    return { success: "Divisão excluída.", tone: "neutral" };
  });
}

/** Solta a divisão antes, depois ou dentro (no fim) de outra, arrastando na lista (ordem dos locais em Materiais e nos seletores). */
export async function placeLocation(id: string, target: string, place: DropPlace): Promise<ActionResult> {
  return runAction(managerOnly, async ({ db }) => {
    await locations.place(db, id, target, place);
    revalidatePath("/inventario/configuracoes/divisoes");
    revalidatePath("/inventario/materiais");
  });
}
