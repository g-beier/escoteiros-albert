"use client";

import { useId, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Label } from "@geas/ui/components/label";

export function OwnershipFilter({ checked, href, label }: { checked: boolean; href: string; label: string }) {
  const id = useId();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <section aria-label="Filtros" aria-busy={pending} className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={pending}
        onCheckedChange={() => startTransition(() => router.replace(href, { scroll: false }))}
      />
      <Label htmlFor={id}>{label}</Label>
    </section>
  );
}
