"use client";

import { ErrorScreen } from "@/components/shell/error-screen";

/** Falha ao carregar uma tela do Associados (DataError de lib/server, conexão): mensagem, código e tentar de novo. */
export default function AssociatesError(props: { error: Error & { digest?: string }; retry: () => void }) {
  return <ErrorScreen {...props} module="associados" />;
}
