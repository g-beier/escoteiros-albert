"use client";

import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  IconAlertCircle,
  IconChevronDown,
  IconDownload,
  IconFileText,
  IconPhoto,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import {
  prepareAttachmentUpload,
  registerAttachment,
  removeAttachment,
  updateAttachment,
} from "@/app/(financeiro)/financeiro/lancamentos/actions";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Button, buttonVariants } from "@geas/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { FilePicker } from "@geas/ui/components/file-picker";
import { Spinner } from "@geas/ui/components/spinner";
import { cn } from "@geas/ui/lib/utils";
import { formatCents } from "@/lib/format";
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_KINDS,
  COMMON_ATTACHMENT,
  attachmentProblem,
  defaultAttachmentKind,
  fileSize,
  type Attachment,
  type AttachmentKind,
} from "@/lib/finance/attachments";

/** Uma linha da lista de rateios; `id` nulo = o que comprova o lançamento todo. */
type Line = { id: string | null; description: string; amountCents: number };
type AttachmentTarget = { kind: AttachmentKind; splitId: string | null };
type EntrySplit = { id: string; description: string; amountCents: number };
/** Arquivo a caminho, na linha em que foi solto. Com `error`, fica até a pessoa tentar de novo ou dispensar. */
type Sending = { key: number; file: File; splitId: string | null; started: boolean; error?: string; retry?: boolean };

const KINDS = Object.entries(ATTACHMENT_KINDS) as [AttachmentKind, string][];

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** Envia um arquivo: URL assinada (servidor) → PUT direto no Blob Storage → registro auditado. */
export async function upload(entryId: string, file: File, target?: AttachmentTarget): Promise<string | null> {
  const ticket = await prepareAttachmentUpload(entryId, { name: file.name, type: file.type, size: file.size });
  if ("error" in ticket) return ticket.error;
  const response = await fetch(ticket.uploadUrl, {
    method: "PUT",
    body: file,
    headers: {
      "content-type": ticket.contentType,
      "x-ms-blob-type": "BlockBlob",
      "x-ms-blob-content-type": ticket.contentType,
      "x-ms-blob-cache-control": "private, max-age=3600",
    },
  }).catch(() => null);
  if (!response?.ok) {
    console.error("envio do anexo", response?.status, await response?.text().catch(() => null));
    return `Não foi possível enviar “${file.name}”.`;
  }
  const result = await registerAttachment(entryId, ticket.path, file.name, target);
  return result.error ?? null;
}

let sendingKey = 0;

/**
 * Anexos do lançamento. Com mais de um rateio, a esquerda escolhe o rateio (ou o que é comum a todos) e a direita mostra
 * e recebe os arquivos dele; soltar um arquivo numa linha da esquerda também anexa ali. O tipo entra sugerido pelo sinal
 * do lançamento; a etiqueta do arquivo troca o tipo e muda de rateio, e a seleção acompanha o arquivo.
 */
export function EntryAttachments({
  entryId,
  totalCents,
  splits,
  attachments: saved,
  canEdit,
}: {
  entryId: string;
  totalCents: number;
  /** Rateios gravados. */
  splits: EntrySplit[];
  attachments: Attachment[];
  canEdit: boolean;
}) {
  const [sending, setSending] = useState<Sending[]>([]);
  const [toRemove, setToRemove] = useState<Attachment | null>(null);
  const [removing, startRemove] = useTransition();
  const [, startChange] = useTransition();
  const [attachments, applyChange] = useOptimistic(saved, (list, next: Attachment) =>
    list.map((item) => (item.id === next.id ? next : item)),
  );
  const [announcement, setAnnouncement] = useState("");

  const manySplits = splits.length > 1;
  // rateio que saiu do lançamento: o banco devolve o anexo ao lançamento inteiro
  const lineOf = (splitId: string | null) =>
    manySplits && splits.some((split) => split.id === splitId) ? splitId : null;
  const filesOf = (splitId: string | null) => attachments.filter((item) => lineOf(item.split_id) === splitId);
  const sendingOf = (splitId: string | null) => sending.filter((item) => lineOf(item.splitId) === splitId);
  const lines: Line[] = [{ id: null, description: COMMON_ATTACHMENT, amountCents: totalCents }, ...splits];
  const commonCovered = manySplits && filesOf(null).length > 0;
  const [selected, setSelected] = useState<string | null>(() =>
    filesOf(null).length ? null : (lines.find((line) => filesOf(line.id).length)?.id ?? null),
  );
  const current = lines.find((line) => line.id === lineOf(selected)) ?? lines[0];

  const patchSending = (key: number, patch: Partial<Sending>) =>
    setSending((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  const dropSending = (key: number) => setSending((list) => list.filter((item) => item.key !== key));

  async function send(item: Sending) {
    patchSending(item.key, { started: true, error: undefined });
    const error = await upload(entryId, item.file, {
      kind: defaultAttachmentKind(totalCents),
      splitId: item.splitId,
    }).catch(() => `Sem conexão: “${item.file.name}” não foi enviado.`);
    if (error) patchSending(item.key, { error, retry: true });
    else {
      dropSending(item.key);
      setAnnouncement(`“${item.file.name}” anexado.`);
    }
  }

  async function onFiles(files: File[], splitId: string | null) {
    const items = files.map((file): Sending => {
      const problem = attachmentProblem(file);
      return { key: ++sendingKey, file, splitId, started: false, error: problem ?? undefined };
    });
    setSelected(splitId);
    setSending((list) => [...list, ...items]);
    for (const item of items) if (!item.error) await send(item);
  }

  function change(attachment: Attachment, patch: Partial<Pick<Attachment, "kind" | "split_id">>) {
    const next = { ...attachment, ...patch };
    if (next.kind === attachment.kind && next.split_id === attachment.split_id) return;
    if (next.split_id !== attachment.split_id) {
      // no mesmo clique da mudança: a linha do arquivo não é remontada e o foco volta para a etiqueta
      setSelected(next.split_id);
      const line = splits.find((split) => split.id === next.split_id)?.description ?? COMMON_ATTACHMENT;
      setAnnouncement(`“${attachment.file_name}” agora comprova: ${line}.`);
    }
    startChange(async () => {
      applyChange(next);
      const result = await updateAttachment(attachment.id, { kind: next.kind, splitId: next.split_id });
      if (result.error) {
        setAnnouncement("");
        setSelected(attachment.split_id);
        toast.error(result.error);
      }
    });
  }

  function remove() {
    if (!toRemove) return;
    startRemove(async () => {
      const result = await removeAttachment(toRemove.id);
      setToRemove(null);
      if (result.error) toast.error(result.error);
      else toast.info("Anexo excluído.");
    });
  }

  const list = (splitId: string | null) => {
    const files = filesOf(splitId);
    const onTheWay = sendingOf(splitId);
    if (!files.length && !onTheWay.length) return null;
    return (
      <ul className="m-0 grid list-none grid-cols-1 p-0">
        {files.map((attachment) => (
          <FileRow
            key={attachment.id}
            attachment={attachment}
            href={`/financeiro/lancamentos/${entryId}/anexos/${attachment.id}`}
            splits={manySplits ? splits : []}
            totalCents={totalCents}
            line={splitId}
            canEdit={canEdit}
            onChange={(patch) => change(attachment, patch)}
            onRemove={() => setToRemove(attachment)}
          />
        ))}
        {onTheWay.map((item) => (
          <SendingRow
            key={item.key}
            item={item}
            onRetry={() => void send(item)}
            onDismiss={() => dropSending(item.key)}
          />
        ))}
      </ul>
    );
  };

  const picker = (line?: Line) => (
    <FilePicker
      id="attachment-file"
      size="lg"
      aria-label={line ? `Anexar em ${line.description}` : "Anexar arquivo"}
      text={
        <>
          <span className="pointer-coarse:hidden">Arraste arquivos para cá ou clique para escolher</span>
          <span className="hidden pointer-coarse:inline">Escolher arquivo ou tirar foto</span>
        </>
      }
      multiple
      accept={ATTACHMENT_ACCEPT}
      onChange={(event) => void onFiles(takeFiles(event), line?.id ?? null)}
    />
  );

  return (
    <SectionCard aria-labelledby="attachments-title" className="@container">
      <SectionHeader
        title="Anexos"
        titleId="attachments-title"
        description="Cópia digital de notas e recibos: PDF, JPG, PNG ou HEIC, até 3 MB cada. A situação Pendente/Arquivado continua indicando a pasta física."
      >
        {attachments.length > 0 && (
          <SectionCount>{attachments.length === 1 ? "1 arquivo" : `${attachments.length} arquivos`}</SectionCount>
        )}
      </SectionHeader>

      {manySplits ? (
        <div className="grid grid-cols-1 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <ul aria-label="Rateios" className="m-0 list-none divide-y border-b p-0 @2xl:border-r @2xl:border-b-0">
            {lines.map((line) => (
              <li key={line.id ?? "common"}>
                <DropLine onFiles={canEdit ? (files) => void onFiles(files, line.id) : undefined}>
                  <LineButton
                    line={line}
                    selected={line.id === current.id}
                    files={filesOf(line.id).length}
                    sending={sendingOf(line.id)}
                    covered={line.id !== null && commonCovered}
                    onSelect={() => setSelected(line.id)}
                  />
                </DropLine>
              </li>
            ))}
          </ul>
          <DropLine
            onFiles={canEdit ? (files) => void onFiles(files, current.id) : undefined}
            className="@container grid grid-cols-1 content-start gap-2 px-4 py-3"
            aria-label={current.description}
          >
            {list(current.id) ?? (
              <p className="m-0 py-1.5 text-sm text-muted-foreground">
                {current.id && commonCovered
                  ? "Sem arquivo próprio. O anexo comum a todos os rateios já cobre este."
                  : current.id
                    ? "Este rateio ainda não tem arquivo."
                    : "Nenhum arquivo comum. Use para o que comprova o lançamento todo, como uma nota única."}
              </p>
            )}
            {canEdit && picker(current)}
          </DropLine>
        </div>
      ) : (
        <DropLine
          onFiles={canEdit ? (files) => void onFiles(files, null) : undefined}
          className="@container grid grid-cols-1 gap-2 px-4 py-3"
        >
          {list(null)}
          {canEdit
            ? picker()
            : !attachments.length && <p className="m-0 text-sm text-muted-foreground">Nenhum arquivo anexado.</p>}
        </DropLine>
      )}
      <p className="sr-only" role="status">
        {announcement}
      </p>

      <Dialog
        open={toRemove !== null}
        onOpenChange={(open) => {
          if (!open) setToRemove(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir anexo?</DialogTitle>
            <DialogDescription>
              “{toRemove?.file_name}” será excluído do armazenamento. A exclusão fica registrada na auditoria; a
              situação da pasta física não muda.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToRemove(null)}>
              Cancelar
            </Button>
            <Button variant="destructive-solid" onClick={remove} disabled={removing}>
              {removing ? "Excluindo…" : "Excluir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}

/** Arquivos escolhidos; limpa o campo para o mesmo arquivo poder ser escolhido de novo. */
function takeFiles(event: React.ChangeEvent<HTMLInputElement>) {
  const files = [...(event.target.files ?? [])];
  event.target.value = "";
  return files;
}

/** Área que recebe arquivos arrastados do computador. Sem `onFiles` (só consulta), é uma caixa comum. */
function DropLine({
  onFiles,
  className,
  children,
  ...aria
}: {
  onFiles?: (files: File[]) => void;
  className?: string;
  children: React.ReactNode;
  "aria-label"?: string;
}) {
  const [over, setOver] = useState(false);
  const hasFiles = (event: React.DragEvent) => event.dataTransfer.types.includes("Files");
  return (
    <div
      role={aria["aria-label"] ? "group" : undefined}
      {...aria}
      data-over={over || undefined}
      className={cn(
        "transition-colors data-over:bg-secondary data-over:outline-2 data-over:-outline-offset-2 data-over:outline-primary data-over:outline-dashed",
        className,
      )}
      onDragOver={(event) => {
        if (!onFiles || !hasFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        if (!onFiles || !hasFiles(event)) return;
        event.preventDefault();
        setOver(false);
        onFiles([...event.dataTransfer.files]);
      }}
    >
      {children}
    </div>
  );
}

/** Linha da lista de rateios: escolhe de quem são os arquivos à direita e diz quantos há, ou o que falta. */
function LineButton({
  line,
  selected,
  files,
  sending,
  covered,
  onSelect,
}: {
  line: Line;
  selected: boolean;
  files: number;
  sending: Sending[];
  covered: boolean;
  onSelect: () => void;
}) {
  const failed = sending.some((item) => item.error);
  const status = failed
    ? "arquivo não enviado"
    : sending.length
      ? "enviando…"
      : files
        ? files === 1
          ? "1 arquivo"
          : `${files} arquivos`
        : covered
          ? "coberto pelo anexo comum"
          : line.id
            ? "sem arquivo"
            : "nenhum arquivo";
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:bg-brand-purple-soft"
    >
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-semibold" title={line.description}>
          {line.description}
        </span>
        <span className={cn("block text-xs", failed ? "text-destructive" : "text-muted-foreground")}>{status}</span>
      </span>
      <span className="shrink-0 num text-sm">{formatCents(line.amountCents)}</span>
    </button>
  );
}

const ROW = "grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-1.5";

function FileRow({
  attachment,
  href,
  splits,
  totalCents,
  line,
  canEdit,
  onChange,
  onRemove,
}: {
  attachment: Attachment;
  href: string;
  /** Linhas para onde o arquivo pode ir; vazio com um rateio só. */
  splits: EntrySplit[];
  totalCents: number;
  line: string | null;
  canEdit: boolean;
  onChange: (patch: Partial<Pick<Attachment, "kind" | "split_id">>) => void;
  onRemove: () => void;
}) {
  const Icon = attachment.content_type === "application/pdf" ? IconFileText : IconPhoto;
  const name = attachment.file_name;
  const kind = ATTACHMENT_KINDS[attachment.kind];
  const tagPlace = "col-start-2 row-start-2 justify-self-start @2xl:col-start-3 @2xl:row-start-1";
  return (
    <li className={cn(ROW, "@2xl:grid-cols-[1.25rem_minmax(0,26rem)_14.5rem_auto] @2xl:justify-start")}>
      <Icon className="size-5 text-muted-foreground" aria-hidden />
      <div className="min-w-0">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="block truncate text-sm font-medium text-primary hover:underline"
          title={`Abrir ${name}`}
        >
          {name}
        </a>
        <span className="block num text-xs text-muted-foreground">
          {fileSize(attachment.size_bytes)} · {dateTime.format(new Date(attachment.created_at))}
        </span>
      </div>
      {canEdit ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                className={cn(tagPlace, "touch-target -ml-2 @2xl:ml-0")}
                aria-label={`Tipo${splits.length ? " e rateio" : ""} de ${name}: ${kind}`}
              >
                {kind}
                <IconChevronDown data-icon="inline-end" aria-hidden />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Tipo</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={attachment.kind}
                onValueChange={(value) => onChange({ kind: value as AttachmentKind })}
              >
                {KINDS.map(([value, label]) => (
                  <DropdownMenuRadioItem key={value} value={value} closeOnClick>
                    {label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            {splits.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Comprova</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={line ?? ""}
                    onValueChange={(value) => onChange({ split_id: (value as string) || null })}
                  >
                    {[{ id: "", description: COMMON_ATTACHMENT, amountCents: totalCents }, ...splits].map((split) => (
                      <DropdownMenuRadioItem key={split.id} value={split.id} closeOnClick>
                        <span className="min-w-0 flex-1 truncate">{split.description}</span>
                        <span className="num text-muted-foreground">{formatCents(split.amountCents)}</span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuGroup>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className={cn(tagPlace, "text-xs text-muted-foreground")}>{kind}</span>
      )}
      <div className="col-start-3 row-start-1 flex items-center gap-1 @2xl:col-start-4 pointer-coarse:gap-4">
        <a
          href={`${href}?baixar=1`}
          className={cn(buttonVariants({ variant: "ghost", size: "icon-lg" }), "touch-target")}
          aria-label={`Baixar ${name}`}
          title="Baixar"
        >
          <IconDownload className="size-5" aria-hidden />
        </a>
        {canEdit && (
          <Button
            variant="ghost"
            size="icon-lg"
            className="touch-target"
            aria-label={`Excluir ${name}`}
            title="Excluir anexo"
            onClick={onRemove}
          >
            <IconTrash className="size-5" />
          </Button>
        )}
      </div>
    </li>
  );
}

/** Arquivo na fila, sendo enviado ou recusado; o erro fica na linha, com o que fazer. */
function SendingRow({ item, onRetry, onDismiss }: { item: Sending; onRetry: () => void; onDismiss: () => void }) {
  return (
    <li className={cn(ROW, "@2xl:grid-cols-[1.25rem_minmax(0,26rem)_auto] @2xl:justify-start")}>
      {item.error ? (
        <IconAlertCircle className="size-5 text-destructive" aria-hidden />
      ) : (
        <Spinner aria-hidden role="presentation" className="size-5 text-muted-foreground" />
      )}
      <div className="min-w-0">
        <span className="block truncate text-sm font-medium" title={item.file.name}>
          {item.file.name}
        </span>
        {item.error ? (
          <span role="alert" className="block text-xs text-destructive">
            {item.error}
          </span>
        ) : (
          <span className="block text-xs text-muted-foreground">{item.started ? "Enviando…" : "Na fila"}</span>
        )}
      </div>
      {item.error && (
        <div className="flex items-center gap-1 pointer-coarse:gap-4">
          {item.retry && (
            <Button variant="outline" size="sm" className="touch-target" onClick={onRetry}>
              Tentar de novo
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-lg"
            className="touch-target"
            aria-label={`Dispensar ${item.file.name}`}
            title="Dispensar"
            onClick={onDismiss}
          >
            <IconX className="size-5" />
          </Button>
        </div>
      )}
    </li>
  );
}
