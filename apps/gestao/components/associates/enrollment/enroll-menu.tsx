"use client";

import { IconChevronDown, IconListCheck } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { Link } from "@geas/ui/components/link";

/** "Inscrever…" da lista de Associados: os assistentes do POP 01 e do POP 03. */
export function EnrollMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="lg" />}>
        <IconListCheck data-icon="inline-start" /> Inscrever… <IconChevronDown data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href="/associados/inscricao/nova" />}>Jovem</DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/associados/voluntarios/nova" />}>Voluntário</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
