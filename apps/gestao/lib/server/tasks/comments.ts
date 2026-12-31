import { count, one, rows, rpc } from "@/lib/server/pg/db";
import type { Member } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import {
  commentHref,
  commentPeople,
  commentText,
  type CommentPerson,
  type CommentTarget,
  type CommentView,
  type Notice,
  type NoticeKind,
} from "@/lib/tasks/comments";
import { personShortName, type PlanStatus } from "@/lib/tasks/model";

// Comentários das ações e dos eventos, e os avisos do sininho. A leitura segue a RLS (quem vê as Ações; cada um só os
// próprios avisos); a escrita, `task_comment_*`.

export type Conversation = {
  comments: CommentView[];
  people: CommentPerson[];
  /** Ano encerrado: só leitura. */
  canWrite: boolean;
};

type RawComment = {
  id: string;
  parent_id: string | null;
  author_id: string | null;
  author_associate_id: string | null;
  body: string | null;
  created_at: string;
  edited_at: string | null;
  unread: boolean;
};

async function peopleOf({ db, groupId }: Member): Promise<CommentPerson[]> {
  const [adults, mentionable] = await Promise.all([
    catalog.adults(db, groupId),
    rows<{ id: string }>(db, (sql) => sql`select id from public.task_comment_people(${groupId})`),
  ]);
  return commentPeople(adults, new Set(mentionable.map(({ id }) => id)));
}

/** A conversa de uma ação ou de um evento; nulo se não existe ou não se lê. Abrir marca os avisos dela como lidos. */
export async function conversation(member: Member, target: CommentTarget): Promise<Conversation | null> {
  const { db, groupId } = member;
  const owner = await one<{ task_id: string | null; event_id: string | null; status: PlanStatus }>(db, (sql) =>
    "eventId" in target
      ? sql`select null::uuid as task_id, e.id as event_id, p.status from public.task_events e
          join public.task_plans p on p.id = e.plan_id where e.id = ${target.eventId} and e.group_id = ${groupId}`
      : sql`select case when t.kind = 'evento' and t.event_id is not null then null else t.id end as task_id,
            case when t.kind = 'evento' then t.event_id end as event_id, p.status
          from public.tasks t join public.task_plans p on p.id = t.plan_id
          where t.id = ${target.taskId} and t.group_id = ${groupId}`,
  );
  if (!owner) return null;
  const [raw, people] = await Promise.all([
    rows<RawComment>(
      db,
      (sql) => sql`
      select c.id, c.parent_id, c.author_id, c.author_associate_id, c.body, c.created_at, c.edited_at,
        (n.comment_id is not null) as unread
      from public.task_comments c
      left join public.task_comment_notices n
        on n.comment_id = c.id and n.user_id = ${member.user.id} and n.read_at is null
      where ${owner.event_id ? sql`c.event_id = ${owner.event_id}` : sql`c.task_id = ${owner.task_id}`}
      order by c.created_at, c.id`,
    ),
    peopleOf(member),
  ]);
  const unread = raw.filter((comment) => comment.unread).map(({ id }) => id);
  if (unread.length) await rpc(db, "task_comment_notices_read", { p_group_id: groupId, p_ids: unread });
  const label = new Map(people.map((person) => [person.id, person.label]));
  const canWrite = owner.status !== "encerrado";
  const moderates = member.can(owner.event_id ? "acoes:editar-eventos" : "acoes:editar-acoes");
  return {
    canWrite,
    people,
    comments: raw.map((comment) => {
      const mine =
        comment.author_id === member.user.id ||
        (!comment.author_id && !!comment.author_associate_id && comment.author_associate_id === member.associateId);
      return {
        id: comment.id,
        parentId: comment.parent_id,
        author: (comment.author_associate_id && label.get(comment.author_associate_id)) || null,
        mine,
        body: comment.body,
        createdAt: comment.created_at,
        editedAt: comment.edited_at,
        canDelete: canWrite && comment.body !== null && (mine || moderates),
        unread: comment.unread,
      };
    }),
  };
}

export const add = ({ db }: Member, target: CommentTarget, parentId: string | null, body: string) =>
  rpc(db, "task_comment_add", {
    p_task_id: ("taskId" in target ? target.taskId : null) as string,
    p_event_id: ("eventId" in target ? target.eventId : null) as string,
    p_parent_id: parentId as string,
    p_body: body,
  });
export const edit = ({ db }: Member, id: string, body: string) =>
  rpc(db, "task_comment_edit", { p_id: id, p_body: body });
export const remove = ({ db }: Member, id: string) => rpc(db, "task_comment_delete", { p_id: id });
export const readAll = ({ db, groupId }: Member) => rpc(db, "task_comment_notices_read", { p_group_id: groupId });

export const unreadCount = ({ db, groupId, user }: Member) =>
  count(
    db,
    (sql) => sql`select count(*) from public.task_comment_notices
      where group_id = ${groupId} and user_id = ${user.id} and read_at is null`,
  );

/** Os avisos mais recentes, os não lidos primeiro. */
export async function notices(member: Member, limit = 30): Promise<Notice[]> {
  const { db, groupId, user } = member;
  const raw = await rows<{
    comment_id: string;
    kind: NoticeKind;
    read: boolean;
    body: string;
    created_at: string;
    author_associate_id: string | null;
    title: string;
    year: number;
    task_id: string | null;
    event_id: string | null;
  }>(
    db,
    (sql) => sql`
    select n.comment_id, n.kind, n.read_at is not null as read, c.body, c.created_at, c.author_associate_id,
      coalesce(e.title, t.title) as title, p.year, c.event_id,
      coalesce(c.task_id, (select x.id from public.tasks x where x.event_id = c.event_id and x.kind = 'evento' limit 1))
        as task_id
    from public.task_comment_notices n
    join public.task_comments c on c.id = n.comment_id and c.body is not null
    left join public.task_events e on e.id = c.event_id
    left join public.tasks t on t.id = c.task_id
    join public.task_plans p on p.id = coalesce(e.plan_id, t.plan_id)
    where n.group_id = ${groupId} and n.user_id = ${user.id}
    order by (n.read_at is not null), n.created_at desc
    limit ${limit}`,
  );
  if (!raw.length) return [];
  const adults = await catalog.adults(db, groupId);
  const people = commentPeople(adults, new Set());
  const short = new Map(adults.map((adult) => [adult.id, personShortName(adult.name, adult.nickname)]));
  return raw.map((notice) => ({
    commentId: notice.comment_id,
    kind: notice.kind,
    read: notice.read,
    author: (notice.author_associate_id && short.get(notice.author_associate_id)) || null,
    title: notice.title,
    excerpt: commentText(notice.body, people).replace(/\s+/g, " ").slice(0, 160),
    createdAt: notice.created_at,
    href: commentHref({
      id: notice.comment_id,
      taskId: notice.task_id,
      eventId: notice.event_id,
      year: Number(notice.year),
    }),
  }));
}
