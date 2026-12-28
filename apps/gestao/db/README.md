# Banco e infraestrutura do Gestão

- `init/roles.sql`: cria os papéis compartilhados do cluster (`anon`, `authenticated`, `geas_auth`), sem login.
- `init/schema.sql`: schema atual completo e dados globais de referência de `planning_indicators`. É aplicado somente a um
  banco vazio; o inicializador recusa bancos parciais e não altera um schema já existente.
- `tests/`: pgTAP e scripts psql (`npm run test:db`), sempre dentro de `begin … rollback`.
- `compose.yaml` + `docker/`: infra local (Postgres 17 com pgTAP, Azurite).

O banco começa a partir de uma fotografia completa em `init/schema.sql`, a única fonte do schema para bancos novos. Ao
mudar o schema, atualize `init/schema.sql` e escreva a mesma mudança em `changes/AAAA-MM-DD-N-assunto.sql` para os
bancos que já existem (locais e o do Azure), sem resetar os dados: idempotente (`CREATE OR REPLACE`, `DROP … IF
EXISTS`), com o próprio `begin`/`commit`, aplicada na ordem dos nomes. Local: `psql -f`; Azure: `apply` pelo SSH
(abaixo). Não é um sistema de migrations: nada registra o que já foi aplicado, por isso os arquivos podem rodar de novo;
o que não puder (renumera ou apaga dados) começa com uma conferência que recusa a repetição sem alterar nada. `npm run db:init --workspace=@geas/gestao` inicializa somente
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
| `anon` | não | API pública do site: só executa `public_finance` e `public_associates`, sem ler tabela nenhuma |

`init/roles.sql` cria os papéis sem login. `init/schema.sql` cria o schema `auth` (`users`, `sessions`, `auth.uid()`) e
todo o `public`. O papel de login do app é criado por ambiente (senha nunca vai ao repositório) e recebe os papéis com
`APP_DB_ROLE=geas_app` após a inicialização.

## Azure

No ar desde 2026-12. Plano, custos e etapas: `.azure/deployment-plan.md` e `docs/estimativa-azure.md`
(raiz do repositório). A infraestrutura é descrita em Bicep (`infra/`) e aplicada pelo azd (`azure.yaml`), sempre da
máquina de quem opera. O app é publicado por `infra/scripts/deploy-app.sh`, normalmente pelo botão "Deploy Gestão" do
GitHub Actions (`.github/workflows/deploy.yml`, com aprovação); a manutenção do banco nunca roda no GitHub.

- **Recursos** (`infra/resources.bicep`): VNet (`/27` da integração do App Service, `/28` do Postgres), Postgres
  Flexible 17 B1ms sem endereço público (pg_cron liberado), App Service B1 Linux (Node 24, Always On, health check em
  `/login`, integração com a VNet só para o tráfego privado), Storage sem chave compartilhada (contêiner `comprovantes`,
  CORS só com a origem do app), Key Vault (RBAC, purge protection), Log Analytics com teto diário (console do app,
  plataforma e logs do Postgres) e alertas por e-mail (app fora do ar, erros 5xx, exclusão diária com erro). Uma
  identidade gerenciada, a do app, lê só `database-url` e `google-client-secret`. Quem roda o `azd provision` recebe
  leitura de `database-admin-url` e `app-db-password` para a manutenção.
- **Pacote** (`infra/scripts/deploy-app.sh`): build do Next com os toggles `NEXT_PUBLIC_*` do ambiente do azd, raiz do
  standalone + `.next/static`, `public`, fontes dos PDFs, `scripts/maintenance.mjs`, `scripts/db.mjs`, `db/init` e o
  driver `postgres`. `--pacote` só monta (`apps/gestao/.deploy.zip`); sem a opção, publica por zip deploy e reinicia o
  app (30–60 s fora do ar: o B1 não tem slots).
- **Senhas:** `postgresAdminPassword` e `appDbPassword` (≥ 16 caracteres) e `googleClientSecret` são pedidos pelo azd
  na primeira vez e gravados no Key Vault; a cópia local fica em `.azure/<ambiente>/` (fora do git).

### Manutenção pelo SSH

O banco só é alcançável de dentro da VNet, e o app está nela. A manutenção (`scripts/maintenance.mjs`) roda numa sessão
SSH no próprio app, com a credencial de administrador colada na sessão: ela some quando a sessão fecha e nunca vai para
as configurações do app.

1. Na sua máquina, copie o segredo do Key Vault (um de cada vez):

   ```bash
   eval "$(azd env get-values)"
   az keyvault secret show --vault-name "$AZURE_KEY_VAULT_NAME" -n database-admin-url --query value -o tsv | pbcopy
   ```

2. Abra o SSH: portal do Azure › App Service `$AZURE_APP_SERVICE_NAME` › Ferramentas de desenvolvimento › SSH (login
   do Entra ID; usuário e senha de publicação estão desligados).
3. Na sessão, cole sem eco nem histórico e rode o comando:

   ```bash
   cd /home/site/wwwroot/apps/gestao
   read -rs DATABASE_ADMIN_URL && export DATABASE_ADMIN_URL   # cole e Enter (não aparece)
   node scripts/maintenance.mjs status
   ```

4. Feche a sessão (`exit`) ao terminar.

### Primeira subida (etapa 3 do plano, exige login)

1. `azd provision --preview`, revisar; depois `azd provision`.
2. Reinicie o Postgres uma vez, para carregar o pg_cron (`shared_preload_libraries` só vale após reiniciar):
   `az postgres flexible-server restart -g "$AZURE_RESOURCE_GROUP" -n "$AZURE_POSTGRES_NAME"`.
3. `infra/scripts/github-setup.sh` (da raiz): cria o ambiente `producao` do GitHub (só `main`, aprovação de quem está
   logado no `gh`, ou dos logins passados como argumento) e grava as variáveis do workflow. Depois, Actions › Deploy
   Gestão › Run workflow e aprovar. (Sem GitHub: `infra/scripts/deploy-app.sh` da sua máquina, com `az login`.)
4. Banco, pelo SSH, na ordem:
   - `setup`: além de `DATABASE_ADMIN_URL`, cole `APP_DB_PASSWORD` (segredo `app-db-password`) do mesmo jeito. Cria
     `geas_app`, inicializa o schema e agenda a exclusão diária no pg_cron.
   - `bootstrap`: `export BOOTSTRAP_ADMIN_EMAIL=<e-mail Google>` antes. Recusa se já houver grupo; os demais usuários
     entram por `/usuarios`.
5. **Google:** cliente OAuth "Aplicativo da Web" com o redirect `<APP_URL>/auth/callback` (`APP_URL` sai do
   `azd env get-values`); `GOOGLE_CLIENT_ID` com `azd env set` e novo `azd provision`.
6. **Domínio próprio** (etapa 5): no DNS de `escoteirosalbert.com.br`, `CNAME app → $AZURE_APP_SERVICE_HOST` e
   `TXT asuid.app → <id>` (`az webapp show -g … -n … --query customDomainVerificationId`); depois
   `az webapp config hostname add --hostname app.escoteirosalbert.com.br`, certificado gerenciado
   (`az webapp config ssl create --hostname …`) e `az webapp config ssl bind … --ssl-type SNI`. Por fim
   `azd env set APP_URL_CUSTOM https://app.escoteirosalbert.com.br`, `azd provision` (atualiza `APP_URL` e o CORS) e
   `infra/scripts/github-setup.sh` (atualiza o link do ambiente).

### Rotina

- **Nova versão do app:** Actions › Deploy Gestão › Run workflow (só da `main`, com o CI verde) e aprovar no ambiente
  `producao`; de preferência à noite (o app reinicia). Trocar um toggle `NEXT_PUBLIC_*`: `azd env set`, rodar
  `infra/scripts/github-setup.sh` de novo e fazer o deploy.
- `setup` inicializa somente se o banco estiver vazio, garante os papéis do app e reagenda a exclusão diária; `status`
  verifica se o schema inicial está presente.
- **Mudança de schema** (`db/changes`, vão no pacote): depois do deploy que a traz, pelo SSH com `DATABASE_ADMIN_URL`
  colada na sessão, `node scripts/maintenance.mjs apply <arquivo>` para cada arquivo novo, na ordem dos nomes. Um
  erro desfaz o arquivo inteiro: corrija e siga a partir dele. Nunca volte a um arquivo anterior ao último aplicado: ele
  pode repor a versão antiga de uma função que um arquivo seguinte mudou.
- **Backups:** os automáticos do Flexible Server (7 dias, restauração para qualquer momento, num servidor novo). Não há
  `pg_dump` no pacote.
- **Trocar a senha do app:** novo `appDbPassword` no azd, `azd provision`, `setup` pelo SSH, reiniciar o app.
- **Exclusão definitiva de associados** (quarentena de 60 dias): pg_cron, job `geas-purge`, todo dia às 06:15 UTC.
  Histórico em `cron.job_run_details` (banco `postgres`); erro gera alerta por e-mail. Rodar na hora: `purge` pelo SSH.
  Local: `npm run db:purge --workspace=@geas/gestao`.
- **Alertas:** e-mail para `BUDGET_EMAILS` (azd) e os Proprietários da assinatura: app fora do ar (health check < 100%
  por 15 min; com uma instância só, o App Service a troca sozinho só após 1 h), mais de 5 erros 5xx em 15 min, exclusão
  diária com erro, orçamento.

A página Transparência do site lê a API pública do app (`/publico/*`), que responde pelo papel `anon` só com o que foi
publicado em Configurações › Site. O site não acessa o banco.
