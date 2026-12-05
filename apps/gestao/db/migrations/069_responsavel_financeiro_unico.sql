-- 069 — Um único responsável financeiro por jovem. As mensalidades se agrupam por ele (irmãos = jovens com o mesmo
-- responsável financeiro), então cada jovem com responsável tem exatamente um marcado como financeiro:
--   * no máximo um: índice único parcial;
--   * pelo menos um: o primeiro responsável vinculado já entra como financeiro; marcar outro desmarca o anterior;
--     desmarcar ou desvincular o financeiro passa a marca para o próximo responsável do jovem (legal primeiro, depois
--     mãe/pai, depois a ordem de cadastro, como `guardianOrder`). Um jovem sem responsável fica sem (pendência na tela).
-- Na tela a marca é o "$" de cada responsável (`relatives_set_financial`); o formulário não tem mais a caixa.

-- Próximo responsável do jovem para receber a marca, fora `p_except`.
create function public.relative_financial_candidate(p_associate_id uuid, p_except uuid) returns uuid
  language sql stable security definer set search_path to '' as $$
  select id from public.relative_links
  where associate_id = p_associate_id and id is distinct from p_except
  order by legal desc, (kinship in ('mae', 'pai')) desc, position, created_at
  limit 1;
$$;
revoke all on function public.relative_financial_candidate(uuid, uuid) from public;

-- Dados atuais: quem tem mais de um fica com o primeiro na ordem acima; quem não tem nenhum recebe o primeiro.
with ranked as (
  select id, row_number() over (partition by associate_id
    order by financial desc, legal desc, (kinship in ('mae', 'pai')) desc, position, created_at) as n
  from public.relative_links
)
update public.relative_links l set financial = (r.n = 1)
from ranked r where r.id = l.id and l.financial is distinct from (r.n = 1);

create unique index relative_links_one_financial on public.relative_links(associate_id) where financial;

create function public.relative_links_financial() returns trigger
  language plpgsql security definer set search_path to '' as $$
begin
  -- os ajustes feitos aqui (desmarcar o anterior, promover o próximo) não passam de novo pela regra
  if pg_trigger_depth() > 1 then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_when = 'BEFORE' then
    if new.financial and (tg_op = 'INSERT' or not old.financial) then
      -- marcar este desmarca o anterior (antes de gravar, por causa do índice único)
      update public.relative_links set financial = false
      where associate_id = new.associate_id and financial and id is distinct from new.id;
    elsif tg_op = 'INSERT' then
      -- o primeiro responsável do jovem já entra como financeiro
      new.financial := not exists (select 1 from public.relative_links where associate_id = new.associate_id and financial);
    elsif old.financial and not new.financial and public.relative_financial_candidate(new.associate_id, new.id) is null then
      -- único responsável: continua financeiro
      new.financial := true;
    end if;
    return new;
  end if;
  -- depois de desmarcar ou desvincular o financeiro, a marca passa para o próximo responsável do jovem
  if tg_op = 'DELETE' and old.financial then
    update public.relative_links set financial = true where id = public.relative_financial_candidate(old.associate_id, old.id);
  elsif tg_op = 'UPDATE' and old.financial and not new.financial then
    update public.relative_links set financial = true where id = public.relative_financial_candidate(new.associate_id, new.id);
  end if;
  return null;
end;
$$;

create trigger relative_links_financial_before before insert or update of financial on public.relative_links
  for each row execute function public.relative_links_financial();
create trigger relative_links_financial_after after update of financial or delete on public.relative_links
  for each row execute function public.relative_links_financial();

-- O "$" da tela: torna este o responsável financeiro do jovem (o anterior deixa de ser). Auditado como edição do vínculo.
create function public.relatives_set_financial(p_link_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare
  l public.relative_links;
  previous uuid;
  before_state jsonb;
begin
  select * into l from public.relative_links where id = p_link_id for update;
  if l.id is null or not public.can_write_associates(l.group_id) then raise exception 'Vínculo não encontrado ou sem permissão'; end if;
  if l.financial then return; end if;
  select id into previous from public.relative_links where associate_id = l.associate_id and financial;
  before_state := public.relative_link_snapshot(l.id);
  update public.relative_links set financial = true where id = l.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (l.group_id, auth.uid(), 'relative.link_updated', 'associate', l.associate_id::text,
    jsonb_build_object('before', before_state, 'after', public.relative_link_snapshot(l.id),
      'previous_financial', case when previous is null then null
        else (select r.name from public.relative_links x join public.relatives r on r.id = x.relative_id where x.id = previous) end));
end;
$$;
revoke all on function public.relatives_set_financial(uuid) from public;
grant execute on function public.relatives_set_financial(uuid) to authenticated;
