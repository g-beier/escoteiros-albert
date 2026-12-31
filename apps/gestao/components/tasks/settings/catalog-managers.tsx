"use client";

import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { IconPlus } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { DragHandle, DROP_CLASS, useTreeDrag, type DropPlace } from "@geas/ui/components/tree-drag";
import { cn } from "@geas/ui/lib/utils";
import {
  deleteArea,
  deleteOrganizer,
  deleteSpace,
  reorder,
  saveArea,
  saveGroupRowColor,
  saveOrganizer,
  saveSpace,
} from "@/app/(acoes)/acoes/actions";
import { ActionDialog, type FormAction } from "@/components/shell/action-dialog";
import { catalogActionGroups, CatalogRowActions, useCatalogCommand } from "@/components/shell/catalog-row";
import { RowContextMenu } from "@/components/shell/row-actions";
import { ColorSwatches } from "@geas/ui/components/color-swatches";
import { adultOption, Field, MultiPicker, PickerOrder } from "@/components/tasks/fields";
import { DIRECTORATES, directorateLabels } from "@/lib/associates/controls";
import { HOME_ALERT_MODULES, HOME_ALERT_MODULE_LABELS } from "@/lib/tasks/home-alert-modules";
import { areaFill } from "@/lib/tasks/labels";
import {
  AREA_COLOR_FILL,
  AREA_COLOR_LABELS,
  AREA_MEMBERS_FROM_LABELS,
  type Adult,
  type Area,
  type AreaColor,
  type Organizer,
  type SectionInfo,
  type Space,
  personShortName,
} from "@/lib/tasks/model";

type Kind = "orgaos" | "areas" | "espacos";

/** Ordem por arrasto numa lista sem níveis (salva a lista inteira). */
function useFlatOrder<T extends { id: string }>(kind: Kind, items: T[], labelOf: (item: T) => string) {
  const [ordered, apply] = useOptimistic(items, (current: T[], next: T[]) => next);
  const [placing, start] = useTransition();
  const byId = new Map(ordered.map((i) => [i.id, i]));
  const drag = useTreeDrag({
    order: ordered.map((i) => i.id),
    labelOf: (id) => (byId.get(id) ? labelOf(byId.get(id)!) : ""),
    dropError: (_id, _target, place) => (place === "inside" ? "" : null),
    onDrop: (id, target, place: DropPlace) =>
      start(async () => {
        const moving = byId.get(id);
        if (!moving || id === target) return;
        const rest = ordered.filter((i) => i.id !== id);
        const at = rest.findIndex((i) => i.id === target) + (place === "after" ? 1 : 0);
        const next = [...rest.slice(0, at), moving, ...rest.slice(at)];
        apply(next);
        const result = await reorder(
          kind,
          next.map((i) => i.id),
        );
        if (result.error) toast.error(result.error);
      }),
  });
  return { ordered, drag, placing };
}

/** Excluir com confirmação, pela Server Action de formulário do cadastro (`field` = nome do campo do id). */
function useDelete(action: FormAction, field: string) {
  const [run] = useCatalogCommand();
  return (id: string, label: string) =>
    run(
      () => {
        const data = new FormData();
        data.set(field, id);
        return action({}, data);
      },
      { title: `Excluir ${label}?`, confirmLabel: "Excluir" },
    );
}

function ListCard({
  title,
  description,
  count,
  canManage,
  onNew,
  newLabel,
  children,
}: {
  title: string;
  /** Só quando a aba tem mais de um cartão; senão a explicação fica no cabeçalho da página. */
  description?: string;
  count: string;
  canManage: boolean;
  onNew: () => void;
  newLabel: string;
  children: ReactNode;
}) {
  return (
    <SectionCard>
      <SectionHeader title={title} description={description}>
        <SectionCount>{count}</SectionCount>
        {canManage && (
          <Button onClick={onNew}>
            <IconPlus data-icon="inline-start" /> {newLabel}
          </Button>
        )}
      </SectionHeader>
      <div className="overflow-x-auto">{children}</div>
    </SectionCard>
  );
}

// Órgãos ------------------------------------------------------------------------------------------------------------

export function OrganizersManager({ organizers, canManage }: { organizers: Organizer[]; canManage: boolean }) {
  const { ordered, drag, placing } = useFlatOrder("orgaos", organizers, (o) => o.name);
  const [editing, setEditing] = useState<Organizer | null | "new">(null);
  const remove = useDelete(deleteOrganizer, "organizerId");
  return (
    <ListCard
      title="Órgãos"
      count={`${organizers.length} ${organizers.length === 1 ? "órgão" : "órgãos"}`}
      canManage={canManage}
      onNew={() => setEditing("new")}
      newLabel="Novo órgão"
    >
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Órgão</TableHead>
            <TableHead className="w-32">Nome curto</TableHead>
            <TableHead className="w-32">Tipo</TableHead>
            {canManage && (
              <TableHead className="w-24">
                <span className="sr-only">Ações</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {ordered.map((o) => {
            const drop = drag.dropFor(o.id);
            const groups = canManage
              ? catalogActionGroups({
                  onEdit: () => setEditing(o),
                  onDelete: () => remove(o.id, `o órgão ${o.name}`),
                })
              : [];
            return (
              <RowContextMenu
                key={o.id}
                groups={groups}
                render={
                  <TableRow
                    {...(canManage ? drag.rowProps(o.id) : {})}
                    className={cn(drop && DROP_CLASS[drop], drag.dragKey === o.id && "opacity-50")}
                  />
                }
              >
                <TableCell>
                  <div className="flex items-center gap-2">
                    {canManage && <DragHandle id={o.id} disabled={placing} {...drag.handleProps(o.id)} />}
                    <span className="font-medium">{o.name}</span>
                  </div>
                </TableCell>
                <TableCell>{o.short ?? "—"}</TableCell>
                <TableCell>
                  <span className="flex flex-wrap gap-1">
                    {o.commemorative ? (
                      <Badge variant="caution">Comemorativas</Badge>
                    ) : o.external ? (
                      <Badge variant="muted">De fora</Badge>
                    ) : (
                      <Badge variant="info">Do grupo</Badge>
                    )}
                    {o.courses && <Badge variant="muted">Cursos</Badge>}
                  </span>
                </TableCell>
                {canManage && (
                  <TableCell>
                    <CatalogRowActions name={o.name} groups={groups} onEdit={() => setEditing(o)} />
                  </TableCell>
                )}
              </RowContextMenu>
            );
          })}
        </TableBody>
      </Table>
      {editing && <OrganizerDialog organizer={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </ListCard>
  );
}

function OrganizerDialog({ organizer, onClose }: { organizer: Organizer | null; onClose: () => void }) {
  const [external, setExternal] = useState(organizer?.external ?? true);
  const [commemorative, setCommemorative] = useState(organizer?.commemorative ?? false);
  const [courses, setCourses] = useState(organizer?.courses ?? false);
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={organizer ? "Editar órgão" : "Novo órgão"}
      action={saveOrganizer}
      submitLabel="Salvar"
      hidden={{
        organizerId: organizer?.id ?? "",
        external: external ? "on" : "",
        commemorative: commemorative ? "on" : "",
        courses: courses ? "on" : "",
      }}
    >
      <div className="grid items-start gap-3 sm:col-span-2 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <Field id="organizer-name" name="name" label="Nome">
          <Input id="organizer-name" name="name" defaultValue={organizer?.name} maxLength={60} required />
        </Field>
        <Field id="organizer-short" name="short" label="Nome curto">
          <Input id="organizer-short" name="short" defaultValue={organizer?.short ?? ""} maxLength={12} />
        </Field>
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <div className="flex items-center gap-1.5">
          <Checkbox id="organizer-external" checked={external} onCheckedChange={(v) => setExternal(v === true)} />
          <Label htmlFor="organizer-external" className="font-normal">
            De fora do grupo (eventos com inscrição)
          </Label>
        </div>
        <div className="flex items-center gap-1.5">
          <Checkbox
            id="organizer-commemorative"
            checked={commemorative}
            onCheckedChange={(v) => setCommemorative(v === true)}
          />
          <Label htmlFor="organizer-commemorative" className="font-normal">
            Datas comemorativas (nunca tachadas)
          </Label>
        </div>
        <div className="flex items-center gap-1.5">
          <Checkbox id="organizer-courses" checked={courses} onCheckedChange={(v) => setCourses(v === true)} />
          <Label htmlFor="organizer-courses" className="font-normal">
            Cursos de formação de adultos (aparecem em Associados › Formação)
          </Label>
        </div>
      </div>
    </ActionDialog>
  );
}

// Áreas -------------------------------------------------------------------------------------------------------------

export function GroupRowColorSettings({ color, canManage }: { color: AreaColor; canManage: boolean }) {
  const [editing, setEditing] = useState(false);
  return (
    <SectionCard>
      <SectionHeader title="Cor da linha Grupo" description="Usada na linha Grupo das ações acompanhadas por seção.">
        <Badge variant="muted" style={{ backgroundColor: AREA_COLOR_FILL[color] }}>
          {AREA_COLOR_LABELS[color]}
        </Badge>
        {canManage && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            Alterar cor
          </Button>
        )}
      </SectionHeader>
      {editing && <GroupRowColorDialog initialColor={color} onClose={() => setEditing(false)} />}
    </SectionCard>
  );
}

function GroupRowColorDialog({ initialColor, onClose }: { initialColor: AreaColor; onClose: () => void }) {
  const [color, setColor] = useState<string>(initialColor);
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Cor da linha Grupo"
      action={saveGroupRowColor}
      submitLabel="Salvar cor"
      hidden={{ color }}
    >
      <ColorSwatches legend="Cor" value={color} onChange={setColor} />
    </ActionDialog>
  );
}

export function AreasManager({
  areas,
  adults,
  sections,
  canManage,
}: {
  areas: Area[];
  adults: Adult[];
  sections: SectionInfo[];
  canManage: boolean;
}) {
  const { ordered, drag, placing } = useFlatOrder("areas", areas, (a) => a.name);
  const [editing, setEditing] = useState<Area | null | "new">(null);
  const remove = useDelete(deleteArea, "areaId");
  const adultName = new Map(adults.map((a) => [a.id, personShortName(a.name, a.nickname)]));
  const branchOf = new Map(sections.map((s) => [s.id, s.branch]));
  return (
    <ListCard
      title="Áreas"
      description="As funções vigentes incluem escotistas nas chefias e nas suas seções, e dirigentes na Diretoria. Vincule membros às diretorias específicas, como DA."
      count={`${areas.length} ${areas.length === 1 ? "área" : "áreas"}`}
      canManage={canManage}
      onNew={() => setEditing("new")}
      newLabel="Nova área"
    >
      <Table className="table-fixed">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-1/4 px-1.5 sm:w-44 sm:px-3">Sigla</TableHead>
            <TableHead className="w-[30%] px-1.5 sm:px-3">Área</TableHead>
            <TableHead className="px-1.5 sm:px-3">Membros vinculados</TableHead>
            {canManage && (
              <TableHead className="w-14 px-1.5 sm:w-24 sm:px-3">
                <span className="sr-only">Ações</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {ordered.map((a) => {
            const members = a.memberIds.map((id) => adultName.get(id) ?? "?").join(", ");
            const drop = drag.dropFor(a.id);
            const fill = areaFill(a.color, a.sectionId ? branchOf.get(a.sectionId) : null);
            const groups = canManage
              ? catalogActionGroups({
                  onEdit: () => setEditing(a),
                  onDelete: () => remove(a.id, `a área ${a.name}`),
                  deleteBlocked: a.sectionId
                    ? "Área da seção: sai com a seção"
                    : a.membersFrom
                      ? "Área automática do sistema"
                      : null,
                })
              : [];
            return (
              <RowContextMenu
                key={a.id}
                groups={groups}
                render={
                  <TableRow
                    {...(canManage ? drag.rowProps(a.id) : {})}
                    className={cn(drop && DROP_CLASS[drop], drag.dragKey === a.id && "opacity-50")}
                  />
                }
              >
                <TableCell className="px-1.5 sm:px-3">
                  <div className="flex items-center gap-1 sm:gap-2">
                    {canManage && <DragHandle id={a.id} disabled={placing} {...drag.handleProps(a.id)} />}
                    <span
                      className="min-w-0 truncate rounded-sm px-1.5 py-0.5 text-sm font-bold"
                      title={a.short}
                      style={{ background: fill }}
                    >
                      {a.short}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="px-1.5 break-words whitespace-normal sm:px-3">
                  {a.name}
                  {a.homeAlertModules.length > 0 && (
                    <div className="text-xs text-muted-foreground">
                      {a.homeAlertModules.map((module) => HOME_ALERT_MODULE_LABELS[module]).join(" · ")}
                    </div>
                  )}
                  {a.controlDirectorates.length > 0 && (
                    <div className="text-xs text-muted-foreground">
                      {a.controlDirectorates.map((directorate) => directorateLabels[directorate]).join(" · ")}
                    </div>
                  )}
                </TableCell>
                <TableCell className="px-1.5 text-xs sm:px-3">
                  {a.sectionId || a.membersFrom ? (
                    <span className="block max-w-96 truncate normal-case" title={members}>
                      <span className="text-muted-foreground">
                        {a.sectionId ? "Escotistas da seção" : a.membersFrom && AREA_MEMBERS_FROM_LABELS[a.membersFrom]}
                        :
                      </span>{" "}
                      {members || "ninguém hoje"}
                    </span>
                  ) : a.memberIds.length ? (
                    <span className="block max-w-96 truncate normal-case" title={members}>
                      {members}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                {canManage && (
                  <TableCell className="px-1.5 sm:px-3">
                    <CatalogRowActions name={a.name} groups={groups} onEdit={() => setEditing(a)} />
                  </TableCell>
                )}
              </RowContextMenu>
            );
          })}
        </TableBody>
      </Table>
      {editing && (
        <AreaDialog
          area={editing === "new" ? null : editing}
          adults={adults}
          branchFill={
            editing !== "new" && editing.sectionId ? areaFill(null, branchOf.get(editing.sectionId)) : undefined
          }
          onClose={() => setEditing(null)}
        />
      )}
    </ListCard>
  );
}

function AreaDialog({
  area,
  adults,
  branchFill,
  onClose,
}: {
  area: Area | null;
  adults: Adult[];
  /** Área de seção: a cor do ramo, que vale sem escolha. */
  branchFill?: string;
  onClose: () => void;
}) {
  const [color, setColor] = useState<string>(area?.color ?? (area?.sectionId ? "" : "azul"));
  const automatic = !!(area?.sectionId || area?.membersFrom);
  const activeAdults = adults.filter((a) => a.active).map((a) => adultOption(a));
  const [memberOrder, setMemberOrder] = useState<typeof activeAdults | null>(null);
  const automaticMembers =
    memberOrder ?? (area?.memberIds ?? []).flatMap((id) => activeAdults.filter((option) => option.value === id));
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={area ? "Editar área" : "Nova área"}
      description={
        area?.sectionId
          ? "Área de uma seção: os escotistas ativos dela já são membros."
          : area?.membersFrom
            ? `Área do sistema: os membros são os ${area.membersFrom === "dirigente" ? "dirigentes" : "escotistas"} com função ativa no Associados.`
            : undefined
      }
      action={saveArea}
      submitLabel="Salvar"
      hidden={{ areaId: area?.id ?? "", color }}
    >
      <Field id="area-short" name="short" label="Sigla" hint="Como aparece: DME, DF, Presidente, Chefias.">
        <Input id="area-short" name="short" defaultValue={area?.short} maxLength={16} required />
      </Field>
      <ColorSwatches
        legend="Cor"
        value={color}
        onChange={setColor}
        automatic={branchFill ? { label: "Do ramo", fill: branchFill } : undefined}
      />
      <Field id="area-name" name="name" label="Nome" className="sm:col-span-2">
        <Input id="area-name" name="name" defaultValue={area?.name} maxLength={60} required />
      </Field>
      {automatic ? (
        <fieldset className="grid gap-2 sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">Membros automáticos</legend>
          {automaticMembers.length > 0 ? (
            <PickerOrder items={automaticMembers} onChange={setMemberOrder} />
          ) : (
            <p className="m-0 text-sm text-muted-foreground">Ninguém hoje.</p>
          )}
          {automaticMembers.length > 1 && (
            <p className="m-0 text-xs text-muted-foreground">Arraste pela alça para mudar a ordem.</p>
          )}
          {memberOrder && (
            <>
              <input type="hidden" name="memberOrderChanged" value="1" />
              {memberOrder.map((option) => (
                <input key={option.value} type="hidden" name="memberOrder" value={option.value} />
              ))}
            </>
          )}
        </fieldset>
      ) : (
        <Field
          id="area-members"
          name="member"
          label="Membros vinculados"
          className="sm:col-span-2"
          hint="As ações da área aparecem para essas pessoas ao marcar “Só as minhas”."
        >
          <MultiPicker
            id="area-members"
            name="member"
            options={activeAdults}
            defaultValue={area?.memberIds ?? []}
            placeholder="Buscar adulto…"
          />
        </Field>
      )}
      <fieldset className="grid gap-2 sm:col-span-2">
        <legend className="mb-1.5 text-sm font-medium">Avisos por área no Início</legend>
        <p className="text-xs text-muted-foreground">
          Os membros recebem os avisos marcados conforme suas permissões. Ações, aniversários e promessas são avisos
          comuns.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {HOME_ALERT_MODULES.map((module) => (
            <label key={module} className="flex items-center gap-2 text-sm">
              <Checkbox
                name="homeAlertModule"
                value={module}
                defaultChecked={area?.homeAlertModules.includes(module)}
              />
              {HOME_ALERT_MODULE_LABELS[module]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-2 sm:col-span-2">
        <legend className="mb-1.5 text-sm font-medium">Controle de Dados no Início</legend>
        <p className="text-xs text-muted-foreground">
          Estas diretorias aparecem em Meus avisos para usuários vinculados aos associados da área. Deixe em branco se
          esta área não acompanha pendências do Controle de Dados.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {DIRECTORATES.map((directorate) => (
            <label key={directorate} className="flex items-center gap-2 text-sm">
              <Checkbox
                name="controlDirectorate"
                value={directorate}
                defaultChecked={area?.controlDirectorates.includes(directorate)}
              />
              {directorateLabels[directorate]}
            </label>
          ))}
        </div>
      </fieldset>
    </ActionDialog>
  );
}

// Espaços -----------------------------------------------------------------------------------------------------------

export function SpacesManager({ spaces, canManage }: { spaces: Space[]; canManage: boolean }) {
  const { ordered, drag, placing } = useFlatOrder("espacos", spaces, (s) => s.name);
  const [editing, setEditing] = useState<Space | null | "new">(null);
  const remove = useDelete(deleteSpace, "spaceId");
  return (
    <ListCard
      title="Espaços"
      count={`${spaces.length} ${spaces.length === 1 ? "espaço" : "espaços"}`}
      canManage={canManage}
      onNew={() => setEditing("new")}
      newLabel="Novo espaço"
    >
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Espaço</TableHead>
            <TableHead className="w-44">Pedir</TableHead>
            {canManage && (
              <TableHead className="w-24">
                <span className="sr-only">Ações</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {ordered.map((s) => {
            const drop = drag.dropFor(s.id);
            const groups = canManage
              ? catalogActionGroups({
                  onEdit: () => setEditing(s),
                  onDelete: () => remove(s.id, `o espaço ${s.name}`),
                })
              : [];
            return (
              <RowContextMenu
                key={s.id}
                groups={groups}
                render={
                  <TableRow
                    {...(canManage ? drag.rowProps(s.id) : {})}
                    className={cn(drop && DROP_CLASS[drop], drag.dragKey === s.id && "opacity-50")}
                  />
                }
              >
                <TableCell>
                  <div className="flex items-center gap-2">
                    {canManage && <DragHandle id={s.id} disabled={placing} {...drag.handleProps(s.id)} />}
                    <span className="font-medium">{s.name}</span>
                  </div>
                </TableCell>
                <TableCell>
                  {s.needsRequest ? (
                    <span className="flex items-center gap-2">
                      <Badge variant="caution">Pedir</Badge>
                      {s.requestUrl ? (
                        <a
                          href={s.requestUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline"
                        >
                          Formulário
                        </a>
                      ) : (
                        <span className="text-muted-foreground">sem formulário</span>
                      )}
                    </span>
                  ) : (
                    "—"
                  )}
                </TableCell>
                {canManage && (
                  <TableCell>
                    <CatalogRowActions name={s.name} groups={groups} onEdit={() => setEditing(s)} />
                  </TableCell>
                )}
              </RowContextMenu>
            );
          })}
        </TableBody>
      </Table>
      {editing && <SpaceDialog space={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </ListCard>
  );
}

function SpaceDialog({ space, onClose }: { space: Space | null; onClose: () => void }) {
  const [needs, setNeeds] = useState(space?.needsRequest ?? false);
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={space ? "Editar espaço" : "Novo espaço"}
      action={saveSpace}
      submitLabel="Salvar"
      hidden={{ spaceId: space?.id ?? "", needsRequest: needs ? "on" : "" }}
    >
      <Field id="space-name" name="name" label="Nome" className="sm:col-span-2">
        <Input id="space-name" name="name" defaultValue={space?.name} maxLength={60} required />
      </Field>
      <div className="flex items-center gap-1.5 sm:col-span-2">
        <Checkbox id="space-needs" checked={needs} onCheckedChange={(v) => setNeeds(v === true)} />
        <Label htmlFor="space-needs" className="font-normal">
          Precisa pedir à Comunidade (ex.: salão, quadras do colégio)
        </Label>
      </div>
      {needs && (
        <Field
          id="space-request-url"
          name="requestUrl"
          label="Formulário do pedido"
          hint="Quem reserva abre este link para fazer o pedido."
          className="sm:col-span-2"
        >
          <Input
            id="space-request-url"
            name="requestUrl"
            type="url"
            inputMode="url"
            placeholder="https://"
            defaultValue={space?.requestUrl ?? ""}
            maxLength={500}
          />
        </Field>
      )}
    </ActionDialog>
  );
}
