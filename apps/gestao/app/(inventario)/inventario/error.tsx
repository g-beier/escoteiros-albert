"use client";

import { ErrorScreen } from "@/components/shell/error-screen";

/** Falha ao carregar uma tela do Inventário (DataError de lib/server, conexão): mensagem, código e tentar de novo. */
export default function InventoryError(props: { error: Error & { digest?: string }; retry: () => void }) {
  return <ErrorScreen {...props} module="inventario" />;
}
