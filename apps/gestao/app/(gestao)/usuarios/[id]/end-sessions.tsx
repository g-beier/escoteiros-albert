"use client";

import { useActionState } from "react";
import { Button } from "@geas/ui/components/button";
import { confirmSubmit } from "@geas/ui/components/confirm-dialog";
import { endSessions } from "../actions";
import { withToast } from "../with-toast";

/** Encerra as sessões abertas da pessoa em todos os aparelhos; o acesso dela continua. */
export function EndSessionsButton({ userId, email, self }: { userId: string; email: string; self: boolean }) {
  const [, end, ending] = useActionState(withToast(endSessions), {});
  return (
    <form
      action={end}
      onSubmit={(event) =>
        confirmSubmit(
          event,
          {
            title: self ? "Sair de todos os seus aparelhos?" : `Encerrar as sessões de ${email}?`,
            description: self
              ? "Você sai do Gestão em todos os aparelhos, inclusive neste, e entra de novo com o Google."
              : "A pessoa sai do Gestão em todos os aparelhos e precisa entrar de novo com o Google. As permissões continuam.",
            confirmLabel: "Encerrar sessões",
            destructive: true,
          },
          end,
        )
      }
    >
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="email" value={email} />
      <Button type="submit" variant="outline" size="sm" disabled={ending}>
        Encerrar sessões
      </Button>
    </form>
  );
}
