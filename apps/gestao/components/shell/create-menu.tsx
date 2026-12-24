"use client";

import { IconChevronDown, IconPlus } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { Link } from "@geas/ui/components/link";

export type CreateLink = { href: string; label: string; item: string };

/** Cadastros que a pessoa pode fazer, num botão só; com um único, o botão já é o link dele. */
export function CreateMenu({ links }: { links: CreateLink[] }) {
  if (links.length === 0) return null;
  if (links.length === 1)
    return (
      <Link href={links[0].href} className={buttonVariants({ variant: "outline", size: "lg" })}>
        <IconPlus data-icon="inline-start" aria-hidden /> {links[0].label}
      </Link>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="lg">
            <IconPlus data-icon="inline-start" aria-hidden /> Novo
            <IconChevronDown data-icon="inline-end" aria-hidden />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-44">
        {links.map((link) => (
          <DropdownMenuItem key={link.href} render={<Link href={link.href} />}>
            {link.item}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
