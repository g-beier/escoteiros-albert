import { requireModule } from "@/lib/server/session";

/** Só quem tem acesso às Ações entra; os demais voltam para o Início. */
export default async function AcoesLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requireModule("acoes");
  return children;
}
