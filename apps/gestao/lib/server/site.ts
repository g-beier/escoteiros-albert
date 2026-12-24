import { transparencyReports, publishableMonths, type PublicFinance } from "@/lib/finance/export/transparency";
import { todayInSaoPaulo } from "@/lib/finance/fees";
import type { Db } from "@/lib/server/db";
import { entryDateRange } from "@/lib/server/finance/reports";
import { one, publicDb, rpc } from "@/lib/server/pg/db";

// API pública do site (`/publico/*`) e o que cada módulo publica (Configurações › Site). A leitura pública usa o papel
// `anon`, que só executa public_finance e public_associates: somas, e só do que o Administrador publicou.

const GROUP_NAME = process.env.PUBLIC_SITE_GROUP || "Grupo Escoteiro Albert Schweitzer";
/** Quanto a resposta fica na memória do servidor: visitas ao site não viram consultas. */
const KEEP_MS = 60 * 60_000;
/** Depois de um erro do banco, quanto esperar para tentar de novo. */
const RETRY_MS = 30_000;

type Entry = { until: number; value: Promise<unknown> };
// exceção à regra de não guardar dados do grupo em cache: aqui só há o que já é público. Em globalThis porque a rota e
// a action (que limpa) ficam em bundles diferentes.
const memory = globalThis as unknown as { geasSite?: Map<string, Entry> };
const cache = (memory.geasSite ??= new Map());

/** Valor guardado; vencido, lê de novo (uma leitura por vez) e, se o banco falhar, repete o último valor bom. */
function remember<T>(key: string, load: () => Promise<T>): Promise<T> {
  const known = cache.get(key);
  if (known && known.until > Date.now()) return known.value as Promise<T>;
  const entry: Entry = { until: Date.now() + KEEP_MS, value: Promise.resolve() };
  const value = load().catch((error) => {
    entry.until = Date.now() + RETRY_MS;
    if (known) return known.value as Promise<T>;
    throw error;
  });
  entry.value = value;
  cache.set(key, entry);
  return value;
}

/** Contas publicadas, um relatório por ano (vazio = nada publicado). */
export const publicReports = () =>
  remember("finance", async () => {
    const data = (await rpc(publicDb(), "public_finance", { p_group_name: GROUP_NAME })) as PublicFinance | null;
    return data ? transparencyReports(data) : [];
  });

export type PublicAssociates = { youth: number; adults: number; countedOn: string };

/** Contagem de associados ativos, ou nulo quando não publicada. */
export const publicAssociates = () =>
  remember("associates", async (): Promise<PublicAssociates | null> => {
    const data = (await rpc(publicDb(), "public_associates", { p_group_name: GROUP_NAME })) as {
      youth: number;
      adults: number;
    } | null;
    return data && { youth: data.youth, adults: data.adults, countedOn: todayInSaoPaulo() };
  });

/** Configurações › Site do Financeiro: último mês publicado e os que podem ser escolhidos. */
export async function financePublication(db: Db, groupId: string) {
  const [saved, range] = await Promise.all([
    one<{ until: string | null }>(
      db,
      (sql) => sql`select finance_until as until from public.site_publication where group_id = ${groupId}`,
    ),
    entryDateRange(db, groupId),
  ]);
  return { until: saved?.until ?? null, months: publishableMonths(range.first, todayInSaoPaulo()) };
}

/** Publica as contas até `until` (nulo = tira do site); vale na próxima leitura da API. */
export async function setFinancePublication(db: Db, groupId: string, until: string | null) {
  await rpc(db, "finance_publication_set", { p_group_id: groupId, p_until: until });
  cache.delete("finance");
}

/** Configurações › Site do Associados: contagem publicada e os números de agora. */
export async function associatesPublication(db: Db, groupId: string) {
  const row = await one<{ enabled: boolean; youth: number; adults: number }>(
    db,
    (sql) => sql`
      select coalesce((select associates_count from public.site_publication where group_id = ${groupId}), false) as enabled,
        (count(*) filter (where branch <> 'adulto'))::int as youth, (count(*) filter (where branch = 'adulto'))::int as adults
      from public.associates where group_id = ${groupId} and active`,
  );
  return row ?? { enabled: false, youth: 0, adults: 0 };
}

export async function setAssociatesPublication(db: Db, groupId: string, enabled: boolean) {
  await rpc(db, "associates_publication_set", { p_group_id: groupId, p_enabled: enabled });
  cache.delete("associates");
}
