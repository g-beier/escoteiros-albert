import type { ReactNode } from "react";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { HELP_PATH } from "@/lib/ajuda";
import { pageMember } from "@/lib/server/session";

export default async function HelpLayout({ children }: { children: ReactNode }) {
  const member = await pageMember();
  return (
    <div className="shell geas-wiki-layout">
      <GestaoHeader current={HELP_PATH} member={member} />
      {children}
    </div>
  );
}
