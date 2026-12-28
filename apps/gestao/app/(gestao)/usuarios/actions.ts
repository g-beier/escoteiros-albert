"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { isValidEmail } from "@/lib/auth";
import { isPermission } from "@/lib/permissions";
import { permissionsAdminOrError } from "@/lib/server/session";
import * as users from "@/lib/server/users";

// Pessoas com acesso e modelos de permissões: quem tem `usuarios:gerenciar`; o banco confere de novo.

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
function codes(formData: FormData, name: string) {
  const values = formData.getAll(name).map(String);
  if (!values.every(isPermission)) throw new InputError("Permissão inválida. Recarregue a página.");
  return values;
}

export async function inviteUser(_previous: ActionResult, formData: FormData) {
  return runAction(permissionsAdminOrError, async ({ db, groupId }) => {
    const email = text(formData, "email").toLowerCase();
    if (!isValidEmail(email)) throw new InputError("Informe um e-mail válido.", "email");
    await users.inviteUser(db, groupId, email, text(formData, "presetId") || null);
    revalidatePath("/usuarios", "layout");
    return `${email} cadastrado. Já pode entrar com a conta Google desse e-mail.`;
  });
}

export async function linkAssociate(_previous: ActionResult, formData: FormData) {
  return runAction(permissionsAdminOrError, async ({ db, groupId }) => {
    const associateId = text(formData, "associateId") || null;
    await users.linkAssociate(db, groupId, text(formData, "userId"), associateId);
    revalidatePath("/usuarios", "layout");
    return `Acesso de ${text(formData, "email")} ${associateId ? "ligado ao cadastro" : "desligado do cadastro"}.`;
  });
}

export async function removeUser(_previous: ActionResult, formData: FormData) {
  return runAction(permissionsAdminOrError, async ({ db, groupId }) => {
    await users.removeUser(db, groupId, text(formData, "userId"));
    revalidatePath("/usuarios", "layout");
    return { success: `${text(formData, "email")} saiu do grupo.`, tone: "neutral" };
  });
}

export async function endSessions(_previous: ActionResult, formData: FormData) {
  return runAction(permissionsAdminOrError, async ({ db, groupId }) => {
    const ended = await users.endSessions(db, groupId, text(formData, "userId"));
    revalidatePath("/usuarios", "layout");
    return ended
      ? { success: `Sessões de ${text(formData, "email")} encerradas.` }
      : { success: "Nenhuma sessão aberta.", tone: "neutral" };
  });
}

export async function saveUserPermissions(_previous: ActionResult, formData: FormData) {
  return runAction(permissionsAdminOrError, async ({ db, groupId }) => {
    const changed = await users.savePermissions(db, groupId, {
      userId: text(formData, "userId"),
      grant: codes(formData, "grant"),
      revoke: codes(formData, "revoke"),
    });
    revalidatePath("/usuarios", "layout");
    return changed ? { success: "Permissões salvas." } : { success: "Nada mudou.", tone: "neutral" };
  });
}

export async function savePreset(_previous: ActionResult, formData: FormData) {
  return runAction(permissionsAdminOrError, async ({ db, groupId }) => {
    const name = text(formData, "name");
    if (!name) throw new InputError("Informe o nome do modelo.", "name");
    await users.savePreset(db, groupId, {
      id: text(formData, "presetId") || null,
      name,
      description: text(formData, "description"),
      permissions: codes(formData, "permission"),
    });
    revalidatePath("/usuarios", "layout");
    return `Modelo ${name} salvo.`;
  });
}

export async function deletePreset(_previous: ActionResult, formData: FormData) {
  return runAction(permissionsAdminOrError, async ({ db, groupId }) => {
    await users.deletePreset(db, groupId, text(formData, "presetId"));
    revalidatePath("/usuarios", "layout");
    return { success: `Modelo ${text(formData, "name")} excluído.`, tone: "neutral" };
  });
}
