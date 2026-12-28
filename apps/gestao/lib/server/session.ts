import { cache } from "react";
import { redirect } from "next/navigation";
import { MODULE_ROLE_LABELS, isModuleRole, roleAtLeast, type ModuleRole, type RoleModule } from "@geas/ui/lib/roles";
import { shortPersonName } from "@geas/ui/lib/text";
import { currentUser, type SessionUser } from "@/lib/server/auth";
import type { Permission } from "@/lib/permissions";
import type { Db } from "@/lib/server/db";
import { one, rows, userDb } from "@/lib/server/pg/db";

/** O que o papel (`module_role`, migration 003) permite num módulo. Mesmas regras nas funções SQL `can_*`. */
export type ModulePermissions = {
  role: ModuleRole;
  /** Consulta ou mais: vê o módulo ("Sem acesso" some do menu). */
  canRead: boolean;
  /** Colaborador ou mais: faz o dia a dia (lançamentos, associados, materiais e movimentos); o do Colaborador fica
   * para revisar. */
  canWrite: boolean;
  /** Editor ou mais: revisa, mantém as configurações, importa, concilia e cuida das mensalidades. */
  canReview: boolean;
  /** Administrador: também gerencia os usuários do módulo. */
  canAdmin: boolean;
};

export function permissionsOf(role: ModuleRole): ModulePermissions {
  return {
    role,
    canRead: roleAtLeast(role, "viewer"),
    canWrite: roleAtLeast(role, "contributor"),
    canReview: roleAtLeast(role, "editor"),
    canAdmin: role === "admin",
  };
}

/** Rótulo do papel para o menu do usuário. */
export const roleLabel = (permissions: ModulePermissions) => MODULE_ROLE_LABELS[permissions.role];

/** Usuário logado que pertence a um grupo, com o papel em cada módulo do Gestão. */
export type Member = {
  /** Banco como este usuário (RLS): passar para as funções de lib/server/<módulo>. */
  db: Db;
  user: SessionUser;
  groupId: string;
  /** Associado adulto ligado ao acesso pelo administrador do Associados (avisos da seção do chefe). */
  associateId: string | null;
  finance: ModulePermissions;
  inventory: ModulePermissions;
  associates: ModulePermissions;
  /** Ações (Programa de Grupo, `/acoes`). */
  tasks: ModulePermissions;
  /** Tem a permissão (lib/permissions.ts); o banco confere a mesma com `has_permission`. */
  can: (permission: Permission) => boolean;
  /** Administra algum módulo ou ajusta permissões: abre /usuarios. */
  managesUsers: boolean;
};

export const moduleOf = (member: Member, module: RoleModule): ModulePermissions => member[module];

type Session = { user: null; member: null } | { user: SessionUser; member: Member | null };

const toRole = (value: string | null): ModuleRole => (isModuleRole(value) ? value : "none");

/** Sessão e vínculo com o grupo, lidos uma vez por requisição. Único lugar que lê `memberships`. */
export const getSession = cache(async (): Promise<Session> => {
  const user = await currentUser();
  if (!user) return { user: null, member: null };
  const db = userDb(user.id);
  const data = await one<{
    group_id: string;
    finance_role: string;
    inventory_role: string;
    associates_role: string;
    tasks_role: string;
    associate_id: string | null;
    permissions: string[];
  }>(
    db,
    (sql) => sql`
    select group_id, finance_role, inventory_role, associates_role, tasks_role, associate_id,
      array(select p.permission from public.membership_permissions p
        where p.group_id = m.group_id and p.user_id = m.user_id) as permissions
    from public.memberships m where user_id = ${user.id} order by created_at limit 1`,
  );
  if (!data) return { user, member: null };
  const finance = permissionsOf(toRole(data.finance_role));
  const inventory = permissionsOf(toRole(data.inventory_role));
  const associates = permissionsOf(toRole(data.associates_role));
  const tasks = permissionsOf(toRole(data.tasks_role));
  const permissions = new Set(data.permissions);
  return {
    user,
    member: {
      db,
      user,
      groupId: data.group_id,
      associateId: data.associate_id,
      finance,
      inventory,
      associates,
      tasks,
      can: (permission) => permissions.has(permission),
      managesUsers:
        finance.canAdmin ||
        inventory.canAdmin ||
        associates.canAdmin ||
        tasks.canAdmin ||
        permissions.has("usuarios:gerenciar"),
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
  financeiro: member?.finance.canRead ?? false,
  inventario: member?.inventory.canRead ?? false,
  associados: member?.associates.canRead ?? false,
  acoes: member?.tasks.canRead ?? false,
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

/** Financeiro: quem vê o módulo (rotas de leitura: exportações, anexos). */
export const financeReaderOrError = (denied = "Sem acesso ao Financeiro.") => allowed((m) => m.finance.canRead, denied);
/** Associados: quem vê o módulo (relatórios). */
export const associatesReaderOrError = (denied = "Sem acesso ao Associados.") =>
  allowed((m) => m.associates.canRead, denied);
/** Financeiro, Colaborador ou mais: lançamentos e anexos. */
export const financeWriterOrError = (denied = "Sem permissão para esta alteração.") =>
  allowed((m) => m.finance.canWrite, denied);
/** Financeiro, Editor ou mais: revisão, cadastros, extrato, conciliação e mensalidades. */
export const financeEditorOrError = (denied = "Só Editores do Financeiro podem fazer esta alteração.") =>
  allowed((m) => m.finance.canReview, denied);
/** Ações em lote e importação de lançamentos (015): só o Administrador do Financeiro. */
export const financeAdminOrError = (denied = "Ações em lote são do administrador do Financeiro.") =>
  allowed((m) => m.finance.canAdmin, denied);
/** Inventário: quem vê o módulo (PDF de conferência). */
export const inventoryReaderOrError = (denied = "Sem acesso ao Inventário.") =>
  allowed((m) => m.inventory.canRead, denied);
/** Inventário, Colaborador ou mais: cadastra e movimenta material (o do Colaborador fica para revisar). */
export const inventoryWriterOrError = (denied = "Sem permissão para esta alteração.") =>
  allowed((m) => m.inventory.canWrite, denied);
/** Inventário, Editor ou mais: revisão, divisões, famílias e contagens. */
export const inventoryEditorOrError = (denied = "Só Editores do Inventário podem fazer esta alteração.") =>
  allowed((m) => m.inventory.canReview, denied);
/** Associados, Colaborador ou mais: cadastro, funções, passagens, controle e responsáveis. */
export const associatesWriterOrError = (denied = "Sem permissão para esta alteração.") =>
  allowed((m) => m.associates.canWrite, denied);
/** Marca o Controle de dados. */
export const controlEditorOrError = (denied = "Sem permissão para alterar o controle de dados.") =>
  allowed((m) => m.can("controle:editar"), denied);
/** Associados, Editor ou mais: revisão, seções, itens de controle e importação. */
export const associatesEditorOrError = (denied = "Só Editores do Associados podem fazer esta alteração.") =>
  allowed((m) => m.associates.canReview, denied);
/** Associados, Administrador: contagem publicada no site. */
export const associatesAdminOrError = (denied = "Só o Administrador do Associados publica a contagem.") =>
  allowed((m) => m.associates.canAdmin, denied);
/** Ações: quem vê o módulo (relatórios em PDF). */
export const tasksReaderOrError = (denied = "Sem acesso às Ações.") => allowed((m) => m.tasks.canRead, denied);
/** Ações, Colaborador ou mais: cria ações e eventos, marca o acompanhamento das suas, presença e reservas (o banco
 * confere se a ação é dele ou da área dele). */
export const tasksWriterOrError = (denied = "Sem permissão para esta alteração.") =>
  allowed((m) => m.tasks.canWrite, denied);
/** Ações, Editor ou mais: edita tudo, confirma reservas, configurações e importação. */
export const tasksEditorOrError = (denied = "Só Editores das Ações podem fazer esta alteração.") =>
  allowed((m) => m.tasks.canReview, denied);
/** Administrador de algum módulo (tela de Usuários; o banco confere módulo a módulo). */
export const usersAdminOrError = (denied = "Apenas administradores gerenciam usuários.") =>
  allowed((m) => m.managesUsers, denied);

/** Dá e tira permissões por pessoa (`/usuarios/<id>`). */
export const permissionsAdminOrError = (denied = "Você não tem permissão para ajustar permissões.") =>
  allowed((m) => m.can("usuarios:gerenciar"), denied);

/** Variantes que lançam `Error` com a mensagem, para actions que já tratam exceções. */
async function required(guard: Promise<Guard>): Promise<Member> {
  const member = await guard;
  if ("error" in member) throw new Error(member.error);
  return member;
}

export const requireFinanceEditor = (denied?: string) => required(financeEditorOrError(denied));
export const requireFinanceWriter = (denied?: string) => required(financeWriterOrError(denied));
export const requireAssociatesEditor = (denied?: string) => required(associatesEditorOrError(denied));
export const requireAssociatesWriter = (denied?: string) => required(associatesWriterOrError(denied));
export const requireUsersAdmin = () => required(usersAdminOrError());

/**
 * Nomes (apelido, senão o nome) de quem é Editor ou Administrador de um módulo e tem o acesso ligado a um associado:
 * a quem pedir, por exemplo, para conferir a tesouraria ou marcar os acessos removidos. Só os associados que quem
 * pergunta pode ler (RLS do Associados); quem não tem associado ligado fica de fora.
 */
export async function moduleEditorNames(db: Db, groupId: string, module: RoleModule): Promise<string[]> {
  const column = {
    finance: "finance_role",
    inventory: "inventory_role",
    associates: "associates_role",
    tasks: "tasks_role",
  }[module];
  const list = await rows<{ name: string; nickname: string | null }>(
    db,
    (sql) => sql`
    select a.name, a.nickname
    from public.memberships m join public.associates a on a.id = m.associate_id
    where m.group_id = ${groupId} and m.${sql(column)}::text in ('editor', 'admin') and a.active
    order by a.name`,
  );
  return [...new Set(list.map((row) => shortPersonName(row.name, row.nickname)))];
}
