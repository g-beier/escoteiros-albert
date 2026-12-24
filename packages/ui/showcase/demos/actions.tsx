import { useState } from "react";
import { IconDots, IconDownload, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@geas/ui/components/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { Spinner } from "@geas/ui/components/spinner";
import { Toggle } from "@geas/ui/components/toggle";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@geas/ui/components/tooltip";
import type { Demo } from "../components";
import { Row } from "../layout";

function Buttons() {
  return (
    <div className="grid gap-3">
      <Row>
        <Button>
          <IconPlus data-icon="inline-start" /> Novo material
        </Button>
        <Button variant="outline">
          <IconDownload data-icon="inline-start" /> Exportar
        </Button>
        <Button variant="secondary">Secundário</Button>
        <Button variant="ghost">Cancelar</Button>
        <Button variant="link">Ver todos</Button>
      </Row>
      <Row>
        <Button variant="destructive">Excluir</Button>
        <Button variant="destructive-solid">Desligar</Button>
        <Button disabled>Desabilitado</Button>
        <Button disabled>
          <Spinner /> Salvando…
        </Button>
      </Row>
      <Row>
        <Button size="xs">xs</Button>
        <Button size="sm">sm</Button>
        <Button>padrão</Button>
        <Button size="lg">lg</Button>
        <Button size="icon" variant="outline" aria-label="Editar">
          <IconPencil />
        </Button>
      </Row>
    </div>
  );
}

function Toggles() {
  const [mine, setMine] = useState(true);
  const [mark, setMark] = useState(["ok"]);
  const [period, setPeriod] = useState(["ano"]);
  return (
    <div className="grid gap-3">
      <Row>
        <Toggle variant="outline" pressed={mine} onPressedChange={setMine}>
          Só as minhas
        </Toggle>
        <ToggleGroup aria-label="Presença" value={mark} onValueChange={(v) => setMark(v as string[])}>
          {["ok", "f", "fj"].map((value) => (
            <ToggleGroupItem key={value} value={value} variant="outline">
              {value.toUpperCase()}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Row>
      <ToggleGroup aria-label="Período" value={period} onValueChange={(v) => setPeriod(v as string[])}>
        <ToggleGroupItem value="mes" variant="pill">
          Mês
        </ToggleGroupItem>
        <ToggleGroupItem value="ano" variant="pill">
          Ano
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}

function Menus() {
  return (
    <Row className="items-stretch">
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="Mais ações" />}>
          <IconDots />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-44">
          <DropdownMenuItem>
            <IconPencil /> Editar cadastro…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">
            <IconTrash /> Excluir…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ContextMenu>
        <ContextMenuTrigger className="grid min-h-16 flex-1 place-items-center rounded-lg border border-dashed border-input px-3 text-xs text-muted-foreground">
          Clique com o botão direito aqui
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-44">
          <ContextMenuItem>Abrir ficha</ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem variant="destructive">Dar baixa…</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </Row>
  );
}

function Tooltips() {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger render={<Button variant="outline" />}>Passe o mouse</TooltipTrigger>
        <TooltipContent>Só para complementar: no toque, não aparece.</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export const ACTIONS: Demo[] = [
  { title: "Botões", of: ["button", "spinner"], Example: Buttons },
  { title: "Alternar", of: ["toggle", "toggle-group"], Example: Toggles },
  { title: "Menus de ações", of: ["dropdown-menu", "context-menu"], Example: Menus },
  { title: "Dica", of: ["tooltip"], Example: Tooltips },
];
