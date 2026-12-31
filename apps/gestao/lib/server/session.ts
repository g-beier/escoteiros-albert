import { canOpenAssociates } from "@/lib/associates/access";
import { canOpenFinance } from "@/lib/finance/access";
import { cache } from "react";
import { redirect } from "next/navigation";
import { shortPersonName } from "@geas/ui/lib/text";
import { currentUser, type SessionUser } from "@/lib/server/auth";
import type { Permission } from "@/lib/permissions";
import type { Db } from "@/lib/server/db";
import { one, rows, userDb } from "@/lib/server/pg/db";

/** Usuário logado que pertence a um grupo, com as permissões que tem. */
export type Member = {
  /** Banco como este usuário (RLS): passar para as funções de lib/server/<módulo>. */
  db: Db;
  user: SessionUser;
  groupId: string;
  /** Associado adulto ligado ao acesso em Usuários (avisos da seção do chefe, as próprias ações). */
  associateId: string | null;
  /** Tem a permissão (lib/permissions.ts); o banco confere a mesma com `has_permission`. */
  can: (permission: Permission) => boolean;
};

type Session = { user: null; member: null } | { user: SessionUser; member: Member | null };

/** Sessão e vínculo com o grupo, lidos uma vez por requisição. Único lugar que lê `memberships`. */
export const getSession = cache(async (): Promise<Session> => {
  const user = await currentUser();
  if (!user) return { user: null, member: null };
  const db = userDb(user.id);
  const data = await one<{
    group_id: string;
    associate_id: string | null;
    permissions: string[];
  }>(
    db,
    (sql) => sql`
    select group_id, associate_id,
      array(select p.permission from public.membership_permissions p
        where p.group_id = m.group_id and p.user_id = m.user_id) as permissions
    from public.memberships m where user_id = ${user.id} order by created_at limit 1`,
  );
  if (!data) return { user, member: null };
  const permissions = new Set(data.permissions);
  return {
    user,
    member: {
      db,
      user,
      groupId: data.group_id,
      associateId: data.associate_id,
      can: (permission) => permissions.has(permission),
    },
  };
});

/** Páginas: sem sessão vai para /login; `member` nulo = conta sem grupo (mostrar SetupNeeded). */
export async function pageSession() {
  const session = await getSession();
  if (!session.user) redirect("/login");
  return session;
}

/** Páginas que exigem um grupo: sem grupo volta para o início. */
export async function pageMember(): Promise<Member> {
  const { member } = await pageSession();
  if (!member) redirect("/");
  return member;
}

/** Módulos que o membro vê (menu, seletor de módulo, layouts). */
export type ModuleAccess = { financeiro: boolean; inventario: boolean; associados: boolean; acoes: boolean };
export const moduleAccess = (member: Member | null): ModuleAccess => ({
  financeiro: member ? canOpenFinance(member) : false,
  inventario: member?.can("inventario:ver") ?? false,
  associados: member ? canOpenAssociates(member) : false,
  acoes: member?.can("acoes:ver") ?? false,
});

/** Layout de um módulo: quem não tem acesso a ele volta para o Início (o banco já não deixaria ler os dados), que
 * explica o motivo (`?sem-acesso=<módulo>`) em vez de só trocar de tela. */
export async function requireModule(module: keyof ModuleAccess): Promise<void> {
  const { member } = await pageSession();
  if (!moduleAccess(member)[module]) redirect(`/?sem-acesso=${module}`);
}

type Guard = Member | { error: string };

/** Server Actions e rotas: o membro, ou a mensagem de erro para o usuário. */
export async function memberOrError(): Promise<Guard> {
  const session = await getSession();
  if (!session.user) return { error: "Sessão expirada. Entre novamente." };
  if (!session.member) return { error: "Sua conta ainda não pertence a um grupo." };
  return session.member;
}

async function allowed(test: (member: Member) => boolean, denied: string): Promise<Guard> {
  const member = await memberOrError();
  if ("error" in member) return member;
  return test(member) ? member : { error: denied };
}

/** Quem tem a permissão. */
export const permissionOrError = (permission: Permission, denied = "Você não tem permissão para esta alteração.") =>
  allowed((m) => m.can(permission), denied);
/** Dizer se o evento aconteceu ou cancelar: quem marca, e quem muda os eventos; o banco confere qual dos dois. */
export const eventOutcomeOrError = () =>
  allowed(
    (m) => m.can("acoes:marcar-minhas") || m.can("acoes:editar-eventos"),
    "Você não tem permissão para esta alteração.",
  );
/** Inventário: quem vê o módulo (PDF de conferência, ficha). */
export const inventoryReaderOrError = () => permissionOrError("inventario:ver", "Sem acesso ao Inventário.");
/** Ações: quem vê o módulo (relatórios em PDF). */
export const tasksReaderOrError = () => permissionOrError("acoes:ver", "Sem acesso às Ações.");
/** Cadastra e remove pessoas, dá e tira permissões e cuida dos modelos (`/usuarios`). */
export const permissionsAdminOrError = (denied = "Você não tem permissão para ajustar permissões.") =>
  allowed((m) => m.can("usuarios:gerenciar"), denied);

/** Nomes (curtos) de quem tem a permissão, para dizer a quem pedir o passo que falta; só para quem vê a lista. */
export async function permissionHolderNames(db: Db, groupId: string, permission: Permission): Promise<string[]> {
  const list = await rows<{ name: string; nickname: string | null }>(
    db,
    (sql) => sql`
    select a.name, a.nickname
    from public.membership_permissions p join public.memberships m on m.group_id = p.group_id and m.user_id = p.user_id
      join public.associate_profile_rows a on a.id = m.associate_id
    where p.group_id = ${groupId} and p.permission = ${permission} and a.active
    order by a.name`,
  );
  return [...new Set(list.map((row) => shortPersonName(row.name, row.nickname)))];
}
