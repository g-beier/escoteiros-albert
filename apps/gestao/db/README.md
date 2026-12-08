# Banco e infraestrutura do Gestão

- `init/roles.sql`: cria os papéis compartilhados do cluster (`anon`, `authenticated`, `geas_auth`), sem login.
- `init/schema.sql`: schema atual completo e dados globais de referência de `planning_indicators`. É aplicado somente a um
  banco vazio; o inicializador recusa bancos parciais e não altera um schema já existente.
- `tests/`: pgTAP e scripts psql (`npm run test:db`), sempre dentro de `begin … rollback`.
- `compose.yaml` + `docker/`: infra local (Postgres 17 com pgTAP, Azurite).

O banco começa a partir de uma fotografia completa em `init/schema.sql`, a única fonte do schema (não há pasta de
migrations: nada está em produção). Ao mudar o schema, atualize `init/schema.sql` e aplique a mudança à mão nos bancos
locais existentes (funções com `CREATE OR REPLACE`), sem resetar os dados. `npm run db:init --workspace=@geas/gestao` inicializa somente
bancos vazios; `npm run infra:reset` é explícito e apaga todos os dados locais.

Mensagens de erro: as funções levantam só uma chave (`raise exception 'informe_a_data'`) ou, com parâmetros,
`raise exception '%', public.err('chave', jsonb_build_array(...))`. O texto mostrado ao usuário fica em
`lib/db-errors.json`; para mudar um texto não é preciso tocar no banco.

## Papéis

| Papel | Login | Para quê |
| --- | --- | --- |
| dono (local `postgres`; Azure: o administrador do servidor) | sim | inicializa o schema e é dono das tabelas e funções `security definer`; scripts de manutenção (`DATABASE_ADMIN_URL`) |
| `geas_app` | sim, `NOINHERIT` | conexão do app (`DATABASE_URL`). Sozinho não lê nada: cada transação troca para um dos papéis abaixo |
| `authenticated` | não | usuário logado: RLS e funções auditadas; `auth.uid()` vem de `request.jwt.claims` |
| `geas_auth` | não | login e sessões: só `auth.users` e `auth.sessions` |
| `anon` | não | sem acesso |

`init/roles.sql` cria os papéis sem login. `init/schema.sql` cria o schema `auth` (`users`, `sessions`, `auth.uid()`) e
todo o `public`. O papel de login do app é criado por ambiente (senha nunca vai ao repositório) e recebe os papéis com
`APP_DB_ROLE=geas_app` após a inicialização.

## Azure

Ainda não existe (nada provisionado). Plano, custos e etapas: `.azure/deployment-plan.md` e `docs/estimativa-azure.md`
(raiz do repositório). Tudo é descrito em Bicep (`infra/`) e aplicado pelo azd (`azure.yaml`), nunca pelo CI.

- **Imagens** (`apps/gestao/Dockerfile`, contexto = raiz do monorepo, linux/amd64): `app` (Next standalone, usuário
  não root, porta 3000, heap de 512 MB) e `job` (Node + `pg_dump` 17 + `scripts/maintenance.mjs`, `db.mjs` e os
  scripts em `db/init`). Os toggles `NEXT_PUBLIC_*` entram no build da `app`.
- **Recursos** (`infra/resources.bicep`): VNet (`/27` do ambiente, `/28` do Postgres), Postgres Flexible 17 B1ms sem
  endereço público, Container Apps (0–1 réplica, 0,5 vCPU / 1 GiB), Container Apps Job manual, Storage sem chave
  compartilhada (contêineres `comprovantes` e `backups`, CORS só com a origem do app), ACR Basic, Key Vault (RBAC,
  purge protection), Log Analytics com teto diário e duas identidades gerenciadas: a do app lê só `database-url` e
  `google-client-secret`; a do Job lê a credencial de administrador e grava só em `backups`.
- **Senhas:** `postgresAdminPassword` e `appDbPassword` (≥ 16 caracteres) e `googleClientSecret` são pedidos pelo azd
  na primeira vez e gravados no Key Vault; a cópia local fica em `.azure/<ambiente>/` (fora do git).

### Primeira subida (etapa 3 do plano, exige login)

1. `azd provision --preview`, revisar; depois `azd provision`.
2. `azd deploy`: publica a imagem do app e, pelo hook `infra/hooks/job-image.sh`, a do Job.
3. Banco, pelo Job (de dentro da VNet), na ordem:

   ```bash
   eval "$(azd env get-values)"
   # troca o comando do Job e dispara uma execução (sem override no start, que substituiria as variáveis com segredos)
   job() {
     az containerapp job update -n "$AZURE_CONTAINER_JOB_NAME" -g "$AZURE_RESOURCE_GROUP" --args "$1" -o none &&
     az containerapp job start -n "$AZURE_CONTAINER_JOB_NAME" -g "$AZURE_RESOURCE_GROUP" -o none
   }
   job setup     # cria geas_app com a senha do Key Vault e inicializa o schema
   ```

   Primeiro administrador: `az containerapp job update … --set-env-vars BOOTSTRAP_ADMIN_EMAIL=<e-mail>`, `job bootstrap`
   e depois `--remove-env-vars BOOTSTRAP_ADMIN_EMAIL`. Recusa se já houver grupo; os demais usuários entram por
   `/usuarios`. Saída de cada execução: logs do Job no portal ou `az containerapp job logs show`.
4. **Google:** cliente OAuth "Aplicativo da Web" com o redirect `<APP_URL>/auth/callback` (`APP_URL` sai do
   `azd env get-values`); `GOOGLE_CLIENT_ID` com `azd env set` e novo `azd provision`.
5. **Domínio próprio** (etapa 5): `APP_URL_CUSTOM` com `azd env set`, certificado gerenciado no Container Apps.

### Rotina

- `job setup` inicializa somente se o banco estiver vazio e garante os papéis do app; `job status` verifica se o schema
  inicial está presente. Não há comando de migrations.
- Backups: os automáticos do Flexible Server (7 dias); antes de mudanças grandes, `job dump` (`pg_dump -Fc` no
  contêiner `backups`, apagado após 90 dias).
- Trocar a senha do app: novo `appDbPassword` no azd, `azd provision`, `job setup`, nova revisão do app.
- Exclusão definitiva de associados (quarentena de 60 dias): o Job agendado `caj-geas-purge-<ambiente>` roda todo dia
  às 06:15 UTC (o log traz só a contagem). Local: `npm run db:purge --workspace=@geas/gestao`.

O export de transparência do site (`scripts/export-transparency.ts`) lê com `DATABASE_ADMIN_URL`, que no Azure
não é alcançável de fora da VNet: use "Exportar para o site" no Gestão e faça o build com `TRANSPARENCY_SKIP=1`.
