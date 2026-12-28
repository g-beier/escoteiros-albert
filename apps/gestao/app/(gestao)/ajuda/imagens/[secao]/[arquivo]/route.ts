import { getHelpImage } from "@/lib/server/pops";
import { getSession } from "@/lib/server/session";

/** Imagem de um guia da Ajuda, só para quem está logado. O `?v=` é o hash do arquivo: imagem nova, endereço novo. */
export async function GET(_request: Request, { params }: { params: Promise<{ secao: string; arquivo: string }> }) {
  const { member } = await getSession();
  if (!member) return new Response("Entre no Gestão para ver esta imagem.", { status: 401 });
  const { secao, arquivo } = await params;
  const image = await getHelpImage(secao, arquivo);
  if (!image) return new Response("Imagem não encontrada.", { status: 404 });
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=31536000, immutable" },
  });
}
