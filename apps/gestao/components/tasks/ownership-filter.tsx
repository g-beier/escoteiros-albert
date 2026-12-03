"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Toggle } from "@geas/ui/components/toggle";

/** Filtro de um clique ("Só as minhas"): troca a URL sem rolar a página. */
export function OwnershipFilter({ checked, href, label }: { checked: boolean; href: string; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <section aria-label="Filtros" aria-busy={pending} className="flex items-center gap-2">
      <Toggle
        variant="outline"
        pressed={checked}
        disabled={pending}
        onPressedChange={() => startTransition(() => router.replace(href, { scroll: false }))}
      >
        {label}
      </Toggle>
    </section>
  );
}
