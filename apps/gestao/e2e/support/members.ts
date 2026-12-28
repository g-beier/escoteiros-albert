import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import type { Permission } from "@/lib/permissions";
import { ensureUser, literal, psql } from "./db";
import { E2E_ADMIN_EMAIL } from "./env";
import { loginAs } from "./login";

// Listas que se repetem nos testes: ver um módulo, e fazer o dia a dia nele sem revisar.
export const SEES_FINANCE: Permission[] = [
  "financeiro:ver-resumo",
  "financeiro:ver-lancamentos",
  "recibos:ver",
  "dividas:ver",
];
export const WRITES_FINANCE: Permission[] = [
  ...SEES_FINANCE,
  "financeiro:lancar",
  "mensalidades:ver",
  "dividas:ver-nomes",
];
export const SEES_ASSOCIATES: Permission[] = [
  "associados:ver-lista",
  "associados:ver-fichas",
  "controle:ver",
  "frequencia:ver",
  "formacao:ver",
];
export const SEES_INVENTORY: Permission[] = ["inventario:ver"];
export const WRITES_INVENTORY: Permission[] = [
  ...SEES_INVENTORY,
  "inventario:movimentar",
  "inventario:editar-materiais",
];

/** Põe a pessoa no grupo E2E com exatamente estas permissões (cadastra se faltar). */
export function joinGroup(email: string, permissions: readonly Permission[]) {
  ensureUser(email);
  const member = `from public.memberships m join auth.users a on a.id = m.user_id, auth.users u
     where a.email = ${literal(E2E_ADMIN_EMAIL)} and u.email = ${literal(email)}`;
  psql(`
    begin;
    insert into public.memberships(group_id, user_id) select m.group_id, u.id ${member} on conflict do nothing;
    delete from public.membership_permissions where user_id = (select id from auth.users where email = ${literal(email)});
    insert into public.membership_permissions(group_id, user_id, permission)
      select m.group_id, u.id, unnest(array[${permissions.map(literal).join(", ")}]::text[]) ${member};
    commit;
  `);
}

/** Página numa sessão própria (sem a do administrador), já logada pelo login de teste. */
export async function pageAs(browser: Browser, email: string, options: BrowserContextOptions = {}): Promise<Page> {
  const context = await browser.newContext({ ...options, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await loginAs(page, email);
  return page;
}
