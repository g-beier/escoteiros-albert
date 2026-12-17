-- Data em que o registro passou a definitivo: as mensalidades contam a partir do mês dela (antes, provisório, não
-- se cobra). Nula = definitivo desde a entrada (cadastros antigos, definitivo direto). Idempotente.
begin;

alter table public.associates add column if not exists definitive_on date;
comment on column public.associates.definitive_on is
  'Dia em que o registro passou de provisório a definitivo (mensalidades contam a partir do mês). Nulo = desde a entrada.';

create or replace function public.associates_definitive_on() returns trigger
    language plpgsql
    set search_path to ''
    as $$
begin
  if new.registration = 'provisorio' then
    new.definitive_on := null;
  elsif old.registration = 'provisorio' and new.definitive_on is null
    -- criado nesta mesma transação (definitivo direto, importação): conta desde a entrada
    and old.created_at < now()
    and coalesce(current_setting('geas.importing', true), '') <> 'on' then
    new.definitive_on := (now() at time zone 'America/Sao_Paulo')::date;
  end if;
  return new;
end;
$$;

drop trigger if exists associates_definitive_on on public.associates;
create trigger associates_definitive_on before update of registration on public.associates
  for each row execute function public.associates_definitive_on();

-- importação: coluna "definitivo em" de pessoas.csv
CREATE OR REPLACE FUNCTION public.import_people(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  a public.associates%rowtype;
  person_id uuid;
  branch public.scout_branch;
  section_id uuid;
  patrol_id uuid;
  created int := 0;
  updated int := 0;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'sem_permissao_para_importar_no_associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      person_id := public.import_find_associate(p_group_id, (r->>'id')::uuid, r->>'name', public.import_date(r, 'birth'));

      if person_id is null then
        branch := (r->>'branch')::public.scout_branch;
        if branch is null then raise exception 'ramo_e_obrigatorio_para_cadastrar'; end if;
        section_id := case when public.import_text(r, 'section') is not null then public.import_section(p_group_id, branch, public.import_text(r, 'section')) end;
        patrol_id := case when section_id is not null and public.import_text(r, 'patrol') is not null then public.import_patrol(section_id, public.import_text(r, 'patrol')) end;
        perform public.import_set_id('associates', (r->>'presetId')::uuid);
        person_id := public.associates_create(p_group_id, r->>'name', branch, section_id, patrol_id,
          public.import_date(r, 'birth'), public.import_date(r, 'promise'), public.import_date(r, 'joined'), public.import_text(r, 'notes'));
        perform public.import_set_id('associates', null);
        if public.import_text(r, 'nickname') is not null or r ? 'registration' then
          select * into a from public.associates where id = person_id;
          perform public.associates_update(person_id, a.name, a.birth_date, a.promise_date, a.joined_on, a.notes,
            coalesce((r->>'registration')::public.associate_registration, a.registration), public.import_text(r, 'nickname'));
        end if;
        if r ? 'definitiveOn' then
          update public.associates set definitive_on = case when registration = 'definitivo' then public.import_date(r, 'definitiveOn') end
          where id = person_id;
        end if;
        if public.import_date(r, 'transitionStarted') is not null and r->>'situation' is distinct from 'desligado' then
          perform public.associates_set_transition(person_id, public.import_date(r, 'transitionStarted'));
        end if;
        if r->>'situation' = 'desligado' then
          perform public.associates_leave(person_id, public.import_date(r, 'left'), public.import_text(r, 'leftReason'));
        end if;
        created := created + 1;
        continue;
      end if;

      select * into a from public.associates where id = person_id;
      branch := coalesce((r->>'branch')::public.scout_branch, a.branch);
      -- Seção e patrulha: a pré-visualização sempre manda as duas chaves (null = sem); sem a chave, ficam as atuais.
      section_id := case
        when not r ? 'section' then a.section_id
        when public.import_text(r, 'section') is null then null
        else public.import_section(p_group_id, branch, public.import_text(r, 'section')) end;
      patrol_id := case
        when not r ? 'patrol' then a.patrol_id
        when public.import_text(r, 'patrol') is null or section_id is null then null
        else public.import_patrol(section_id, public.import_text(r, 'patrol')) end;
      perform public.associates_update(person_id,
        coalesce(public.import_text(r, 'name'), a.name),
        coalesce(public.import_date(r, 'birth'), a.birth_date),
        coalesce(public.import_date(r, 'promise'), a.promise_date),
        coalesce(public.import_date(r, 'joined'), a.joined_on),
        coalesce(public.import_text(r, 'notes'), a.notes),
        coalesce((r->>'registration')::public.associate_registration, a.registration),
        coalesce(public.import_text(r, 'nickname'), a.nickname),
        branch, section_id, patrol_id);
      if r ? 'definitiveOn' then
        update public.associates set definitive_on = case when registration = 'definitivo' then public.import_date(r, 'definitiveOn') end
        where id = person_id;
      end if;
      -- Com uma única movimentação (a entrada do cadastro), ela acompanha a data de entrada corrigida.
      if public.import_date(r, 'joined') is not null
        and (select count(*) from public.associate_movements where associate_id = person_id) = 1 then
        update public.associate_movements set movement_date = public.import_date(r, 'joined')
        where associate_id = person_id and kind = 'entrada' and movement_date <> public.import_date(r, 'joined');
      end if;
      if public.import_date(r, 'transitionStarted') is not null
        and public.import_date(r, 'transitionStarted') is distinct from a.transition_started_on then
        perform public.associates_set_transition(person_id, public.import_date(r, 'transitionStarted'));
      end if;
      if r->>'situation' = 'desligado' and a.active then
        perform public.associates_leave(person_id, public.import_date(r, 'left'), public.import_text(r, 'leftReason'));
      end if;
      updated := updated + 1;
    exception when others then
      raise exception '%', public.err('pessoas_csv_linha', jsonb_build_array(line, sqlerrm));
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated);
end;
$$;


commit;
