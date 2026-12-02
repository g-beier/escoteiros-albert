-- 041 — Ações: tipos sem sobreposição (apps/gestao/docs/acoes/modelo.md).
--
-- O tipo decide o bloco da página do mês e, agora, também as combinações de acompanhamento e prazo que valem:
--
-- | tipo          | bloco                 | acompanhamento                          | prazo                         |
-- | ------------- | --------------------- | --------------------------------------- | ----------------------------- |
-- | evento        | Datas                 | mês a mês até o evento (`mensal`)       | o do evento (ou um dia)       |
-- | mes           | Datas                 | uma vez (`unica`)                       | o mês (`due_kind = mes`)      |
-- | sem_data      | Sem data fixa         | uma vez, por etapas ou mês a mês        | só "até", e só na "uma vez"   |
-- |               |                       | (`unica`, `etapas`, `continua`)         |                               |
-- | continua      | Contínuas             | meses escolhidos (`continua`)           | nenhum                        |
--
-- "Pontual" sai: a ação feita dentro de um mês (sem dia fixo, como a revisão do plano) é a **ação do mês** (`mes`, que
-- vai para o bloco Datas, junto dos eventos); a que tem prazo "até X" é **sem data fixa**. Um gatilho recusa as outras
-- combinações com uma mensagem clara (vale para o app e para a importação por CSV).

alter type public.task_kind rename value 'pontual' to 'mes';

-- Dados que já existem (só em desenvolvimento): cada ação vai para a combinação válida mais próxima.
-- Pontual no mês = ação do mês; pontual com outro prazo (ou sem prazo) = sem data fixa.
update public.tasks set kind = 'sem_data'
where kind = 'mes' and not (due_kind = 'mes' and due_on is not null);
update public.tasks set cadence = 'unica' where kind = 'mes' and cadence <> 'unica';
-- sem data fixa "no mês" = ação do mês
update public.tasks set kind = 'mes', cadence = 'unica'
where kind = 'sem_data' and due_kind = 'mes' and due_on is not null;
-- sem data fixa "todo mês até a data" = mês a mês nos meses entre o início e o prazo (ou o ano todo)
update public.tasks t set cadence = 'continua', due_on = null, due_kind = 'dia',
  months = coalesce((select array_agg(distinct extract(month from d)::smallint order by extract(month from d)::smallint)
    from generate_series(date_trunc('month', coalesce(t.starts_on, t.due_on)), t.due_on, interval '1 month') d
    where t.due_on is not null and coalesce(t.starts_on, t.due_on) <= t.due_on), '{1,2,3,4,5,6,7,8,9,10,11,12}')
where t.kind = 'sem_data' and t.cadence = 'mensal';
-- sem data fixa: prazo só "até", e só na "uma vez"
update public.tasks set due_on = null, due_kind = 'dia' where kind = 'sem_data' and cadence <> 'unica' and due_on is not null;
update public.tasks set due_kind = 'ate' where kind = 'sem_data' and due_on is not null and due_kind <> 'ate';
-- contínua: meses escolhidos, sem prazo
update public.tasks t set cadence = 'continua', due_on = null, due_kind = 'dia',
  months = case when cardinality(t.months) > 0 then t.months else '{1,2,3,4,5,6,7,8,9,10,11,12}' end
where t.kind = 'continua' and (t.cadence <> 'continua' or t.due_on is not null);
-- evento: mês a mês até o evento
update public.tasks set cadence = 'mensal' where kind = 'evento' and cadence <> 'mensal';

/** Recusa combinação de tipo, acompanhamento e prazo que não vale (tabela no cabeçalho desta migration). */
create function public.tasks_shape_guard() returns trigger
  language plpgsql set search_path to '' as $$
begin
  if new.kind = 'evento' and new.cadence <> 'mensal' then
    raise exception 'A ação de um evento é acompanhada mês a mês até o evento';
  elsif new.kind = 'mes' then
    if new.due_kind <> 'mes' or new.due_on is null then raise exception 'Escolha o mês da ação do mês'; end if;
    if new.cadence <> 'unica' then raise exception 'A ação do mês tem um registro só'; end if;
  elsif new.kind = 'sem_data' then
    if new.cadence = 'mensal' then
      raise exception 'Na ação sem data fixa, escolha acompanhar uma vez, por etapas ou mês a mês';
    end if;
    if new.due_on is not null and (new.cadence <> 'unica' or new.due_kind <> 'ate') then
      raise exception 'Na ação sem data fixa, o prazo é só "até" uma data, quando ela é feita uma vez';
    end if;
  elsif new.kind = 'continua' then
    if new.cadence <> 'continua' then raise exception 'A ação contínua é acompanhada nos meses escolhidos'; end if;
    if new.due_on is not null then raise exception 'A ação contínua não tem prazo'; end if;
  end if;
  return new;
end;
$$;

create trigger tasks_shape_guard before insert or update of kind, cadence, due_on, due_kind on public.tasks
  for each row execute function public.tasks_shape_guard();
