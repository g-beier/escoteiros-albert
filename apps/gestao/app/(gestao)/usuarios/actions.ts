"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { isAdjustable } from "@/lib/permissions";
import { permissionsAdminOrError, usersAdminOrError } from "@/lib/server/session";
import * as users from "@/lib/server/users";

// Usuários do grupo (comum aos módulos): quem administra algum módulo; as regras ficam em lib/server/users.ts e no banco.

function read<T>(value: T | string): T {
  // O e-mail inválido aparece no próprio campo do convite; os demais erros, em toast.
  if (typeof value === "string") throw new InputError(value, value.includes("e-mail") ? "email" : undefined);
  return value;
}

export async function inviteUser(_previous: ActionResult, formData: FormData) {
  return runAction(usersAdminOrError, async ({ db, groupId }) => {
    const message = await users.inviteUser(db, groupId, read(users.readInvite(formData)));
    revalidatePath("/usuarios");
    return message;
  });
}

export async function saveUserRoles(_previous: ActionResult, formData: FormData) {
  return runAction(usersAdminOrError, async ({ db, groupId, user }) => {
    const roles = read(users.readRoles(formData));
    const changed = await users.saveUserRoles(db, groupId, user.id, roles);
    revalidatePath("/usuarios");
    return changed ? { success: `Acesso de ${roles.email} salvo.` } : { success: "Nada mudou.", tone: "neutral" };
  });
}

export async function removeUser(_previous: ActionResult, formData: FormData) {
  return runAction(usersAdminOrError, async ({ db, groupId, user }) => {
    const left = await users.removeUser(db, groupId, user.id, String(formData.get("userId") ?? ""));
    revalidatePath("/usuarios");
    const email = String(formData.get("email") ?? "");
    return {
      success: left ? `${email} saiu do grupo.` : `Acesso de ${email} aos seus módulos removido.`,
      tone: "neutral",
    };
  });
}

export async function saveUserPermissions(_previous: ActionResult, formData: FormData) {
  return runAction(permissionsAdminOrError, async ({ db, groupId }) => {
    const codes = (name: string) => {
      const values = formData.getAll(name).map(String);
      if (!values.every(isAdjustable)) throw new InputError("Permissão inválida. Recarregue a página.");
      return values;
    };
    const userId = String(formData.get("userId") ?? "");
    const changed = await users.savePermissions(db, groupId, {
      userId,
      grant: codes("grant"),
      revoke: codes("revoke"),
    });
    revalidatePath("/usuarios", "layout");
    return changed ? { success: "Permissões salvas." } : { success: "Nada mudou.", tone: "neutral" };
  });
}
