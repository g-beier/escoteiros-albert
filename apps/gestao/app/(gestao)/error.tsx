"use client";

import { ErrorScreen } from "@/components/shell/error-screen";

/** Falha ao carregar uma tela comum (Início, Registro rápido, Usuários, Importar) (DataError de lib/server, conexão): mensagem, código e tentar de novo. */
export default function GestaoError(props: { error: Error & { digest?: string }; retry: () => void }) {
  return <ErrorScreen {...props} />;
}
