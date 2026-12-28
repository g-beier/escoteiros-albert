import { upperCaseName } from "@geas/ui/lib/text";
import { isPermission, type Permission } from "@/lib/permissions";
import { DataError, type Db } from "@/lib/server/db";
import { rows, rpc } from "@/lib/server/pg/db";

// Pessoas com acesso ao grupo e modelos de permissões (telas comuns em /usuarios). Tudo pelas funções SQL auditadas, como
// quem está logado, que precisa de `usuarios:gerenciar`. A pessoa entra com a conta Google do e-mail (lib/server/auth.ts).

export type GroupUser = {
  userId: string;
  email: string;
  signedIn: boolean;
  associateId: string | null;
  permissions: Permission[];
};

export async function listGroupUsers(db: Db, groupId: string): Promise<GroupUser[]> {
  const users = await rpc(db, "group_users", { p_group_id: groupId });
  return users.map((row) => ({
    userId: row.user_id,
    email: row.email,
    signedIn: row.last_sign_in_at !== null,
    associateId: row.associate_id ?? null,
    permissions: row.permissions.filter(isPermission),
  }));
}

/** Adultos que podem ser ligados a um acesso, por nome; desligados no fim. */
export async function linkableAssociates(db: Db, groupId: string): Promise<{ value: string; label: string }[]> {
  const adults = await rpc(db, "linkable_associates", { p_group_id: groupId });
  return adults.map((a) => ({
    value: a.id,
    label: a.active ? upperCaseName(a.name) : `${upperCaseName(a.name)} (desligado)`,
  }));
}

/** Cadastra o e-mail com as permissões do modelo escolhido (ou nenhuma); a pessoa já pode entrar com o Google. */
export async function inviteUser(db: Db, groupId: string, email: string, presetId: string | null): Promise<void> {
  let permissions: Permission[] = [];
  if (presetId) {
    const preset = (await listPresets(db, groupId)).find((entry) => entry.id === presetId);
    if (!preset) throw new DataError("Este modelo não existe mais. Recarregue a página.");
    permissions = preset.permissions;
  }
  await rpc(db, "admin_add_member", { p_group_id: groupId, p_email: email, p_permissions: permissions });
}

/** Liga o acesso ao cadastro de um associado adulto (nulo desliga). */
export async function linkAssociate(db: Db, groupId: string, userId: string, associateId: string | null) {
  await rpc(db, "admin_link_member_associate", {
    p_group_id: groupId,
    p_user_id: userId,
    // o gerador de tipos não marca parâmetro que aceita nulo
    p_associate_id: associateId as string,
  });
}

/** Tira a pessoa do grupo (sem outro grupo, a conta fica bloqueada e as sessões abertas caem). */
export async function removeUser(db: Db, groupId: string, userId: string): Promise<void> {
  await rpc(db, "admin_remove_member", { p_group_id: groupId, p_user_id: userId });
}

/** Encerra as sessões da pessoa em todos os aparelhos (o acesso continua); devolve quantas estavam abertas. */
export async function endSessions(db: Db, groupId: string, userId: string): Promise<number> {
  return Number(await rpc(db, "admin_end_sessions", { p_group_id: groupId, p_user_id: userId }));
}

export type PermissionChange = { userId: string; grant: string[]; revoke: string[] };

/** Dá e tira permissões da pessoa (auditado; o banco confere as exigidas); `false` = nada mudou. */
export async function savePermissions(db: Db, groupId: string, change: PermissionChange): Promise<boolean> {
  return (
    (await rpc(db, "admin_set_permissions", {
      p_group_id: groupId,
      p_user_id: change.userId,
      p_grant: change.grant,
      p_revoke: change.revoke,
    })) === true
  );
}

/** Modelo de permissões: só preenche a lista de uma pessoa; mudá-lo ou excluí-lo não muda ninguém. */
export type PermissionPreset = { id: string; name: string; description: string; permissions: Permission[] };

export async function listPresets(db: Db, groupId: string): Promise<PermissionPreset[]> {
  const presets = await rows<{ id: string; name: string; description: string; permissions: string[] }>(
    db,
    (sql) => sql`
    select id, name, description, permissions from public.permission_presets where group_id = ${groupId} order by lower(name)`,
  );
  return presets.map((preset) => ({ ...preset, permissions: preset.permissions.filter(isPermission) }));
}

export async function savePreset(
  db: Db,
  groupId: string,
  preset: { id: string | null; name: string; description: string; permissions: string[] },
): Promise<void> {
  await rpc(db, "admin_save_permission_preset", {
    p_group_id: groupId,
    // o gerador de tipos não marca parâmetro que aceita nulo
    p_preset_id: preset.id as string,
    p_name: preset.name,
    p_description: preset.description,
    p_permissions: preset.permissions,
  });
}

export async function deletePreset(db: Db, groupId: string, presetId: string): Promise<void> {
  await rpc(db, "admin_delete_permission_preset", { p_group_id: groupId, p_preset_id: presetId });
}
