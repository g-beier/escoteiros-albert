import { publicJson } from "@/lib/public-api";
import { publicReports } from "@/lib/server/site";

export const dynamic = "force-dynamic";

/** GET /publico/transparencia: contas publicadas, por ano, para a página Transparência do site. Sem login. */
export const GET = () => publicJson("transparencia", async () => ({ reports: await publicReports() }));
