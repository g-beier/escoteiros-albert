import { publicJson } from "@/lib/public-api";
import { publicAssociates } from "@/lib/server/site";

export const dynamic = "force-dynamic";

/** GET /publico/associados: quantos jovens e adultos ativos, para a página Transparência do site. Sem login. */
export const GET = () => publicJson("associados", async () => ({ associates: await publicAssociates() }));
