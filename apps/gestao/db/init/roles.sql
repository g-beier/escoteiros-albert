-- Papéis do cluster (existem fora do banco, por isso ficam à parte e são idempotentes).
-- `geas_app` é criado por ambiente; os papéis abaixo não têm login.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'geas_auth') then create role geas_auth nologin; end if;
end $$;
