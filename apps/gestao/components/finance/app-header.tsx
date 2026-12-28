import { GestaoHeader } from "@/components/shell/gestao-header";
import type { Member } from "@/lib/server/session";

/** Cabeçalho do módulo; áreas e permissões em `lib/navigation.ts`. */
export function AppHeader({ member, current }: { member: Member; current: string }) {
  return <GestaoHeader module="financeiro" member={member} current={current} />;
}
