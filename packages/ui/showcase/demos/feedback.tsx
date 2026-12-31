import { useState } from "react";
import { IconInfoCircle, IconTent } from "@tabler/icons-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@geas/ui/components/alert";
import { Button } from "@geas/ui/components/button";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@geas/ui/components/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@geas/ui/components/empty";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { Separator } from "@geas/ui/components/separator";
import type { Demo } from "../components";
import { Row } from "../layout";

const Alerts = () => (
  <div className="grid gap-2">
    <Alert>
      <IconInfoCircle />
      <AlertTitle>Você não tem acesso ao Financeiro</AlertTitle>
      <AlertDescription>Peça a quem administra o módulo.</AlertDescription>
    </Alert>
    <Alert variant="destructive">
      <IconInfoCircle />
      <AlertTitle>Não foi possível salvar</AlertTitle>
      <AlertDescription>O lançamento mudou desde que a tela abriu.</AlertDescription>
    </Alert>
  </div>
);

const Toasts = () => (
  <Row>
    <Button variant="outline" onClick={() => toast.success("Material salvo.")}>
      Sucesso
    </Button>
    <Button variant="outline" onClick={() => toast.error("Sem conexão. Tente de novo.")}>
      Erro
    </Button>
    <Button variant="outline" onClick={() => toast.info("Conta desativada.")}>
      Neutro
    </Button>
    <Button
      variant="outline"
      onClick={() =>
        toast.error(`Não foi possível salvar. ${"Confira a data e o responsável desta atividade. ".repeat(12)}`)
      }
    >
      Texto longo
    </Button>
  </Row>
);

function Windows() {
  const [open, setOpen] = useState(false);
  return (
    <Row>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button variant="outline" />}>Abrir janela</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova divisão</DialogTitle>
            <DialogDescription>Digite algo e aperte Esc para ver a pergunta de descarte.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setOpen(false);
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="v-divisao">Nome</Label>
              <Input id="v-divisao" />
            </div>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
              <Button type="submit">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Button
        variant="destructive"
        onClick={() =>
          void confirmAction({
            title: "Excluir a divisão Cozinha?",
            description: "Os materiais dela ficam sem divisão.",
            confirmLabel: "Excluir",
            destructive: true,
          })
        }
      >
        Pedir confirmação
      </Button>
      <Popover>
        <PopoverTrigger render={<Button variant="outline" />}>Abrir popover</PopoverTrigger>
        <PopoverContent align="start" className="w-56 text-xs">
          Conteúdo curto, ligado ao botão.
        </PopoverContent>
      </Popover>
    </Row>
  );
}

const Empties = () => (
  <div>
    <EmptyState
      art="start"
      title="Nenhum material nesta divisão"
      description="Cadastre o primeiro ou transfira de outra."
      action={<Button size="sm">Novo material</Button>}
    />
    <Separator />
    <EmptyState art="filtered" title="Nenhum material com estes filtros" description="Mude a busca ou os filtros." />
    <Separator />
    <EmptyState title="Nenhum lote com unidades" description="Só texto: cartão pequeno, diálogo ou lista secundária." />
    <Separator />
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <IconTent />
        </EmptyMedia>
        <EmptyTitle>Nenhum acampamento</EmptyTitle>
        <EmptyDescription>Versão com ícone, para uma área inteira vazia.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  </div>
);

export const FEEDBACK: Demo[] = [
  { title: "Avisos na página", of: ["alert"], Example: Alerts },
  { title: "Janelas", of: ["dialog", "confirm-dialog", "popover"], Example: Windows },
  { title: "Estado vazio", of: ["empty-state", "brand-pieces", "empty", "separator"], wide: true, Example: Empties },
  { title: "Notificações", of: ["sonner"], Example: Toasts },
];
