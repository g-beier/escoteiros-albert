# Azure Deployment Plan

> **Status em 2026-12-28:** Gestão no ar no Azure, com domínio próprio, na versão de 28/12 (`24160b04`: permissões por pessoa, reserva de espaços e novo Calendário), ainda com dados fictícios. As etapas 4 e 5 registram as verificações operacionais e o corte de dados.

Generated: 2026-11-21, revisado com estimativa de uso. Elaborado **sem login no Azure**, a pedido do usuário.
Escopo inicial (2026-11-22): ajustes no projeto de desenvolvimento, com os dados de produção previstos para 2027. Atualização de 2026-12-15: etapas 1 a 3 feitas (revisão 4, opção C, com login);
recursos criados em brazilsouth e app homologado com dados fictícios.
Versão para os voluntários: `docs/estimativa-azure.md`.

## 1. Project Overview

**Goal:** colocar `apps/gestao` em produção no Azure (fase 2 de `docs/migracao-saida-supabase.md`).

**Path:** Modernize Existing. Fora do escopo: `apps/institucional` (FTP manual).

**Resumo (revisão 4, 2026-12-14, opção C):** App Service B1 sempre ligado + Postgres B1ms privado, ~US$ 48/mês
(~US$ 580/ano, 29% do crédito de US$ 2.000), todo fixo: o uso não muda a conta e não há partida a frio. Substitui o
desenho com Container Apps (~US$ 64/mês, ver 5.1), cuja VNet própria custava ~US$ 26/mês só em balanceador e IPs.
Detalhe para os voluntários em `docs/estimativa-azure.md` (versão 5).

**Revisão 5 (2026-12-14, homologação):** o B1 travava com PDFs (CPU em 99%, respostas de 12–55 s, um núcleo) e não
serve a cinco pessoas juntas. Decidido: **B3** (4 núcleos, 7 GB, US$ 59,13/mês) + PDFs numa worker thread
(`lib/server/reports.ts`), total ~US$ 93/mês (~US$ 1.110/ano, 56% do crédito). Teto aceito: ~US$ 150/mês. Avisos do
orçamento em US$ 75, 100, 125 e 140 (base 125: 60/80/100/112%).

**Revisão 6 (2026-12-16, custo medido):** a assinatura tem a franquia gratuita de 12 meses
(`azure-signup-rg/azure-free-service`, 2026-11-16 a 2027-11-16), e o Cost Management mostra o Postgres no medidor
"B1MS Compute - Free" (750 h/mês) com disco e backup a zero. Custo real até 2027-11-16: **~US$ 60/mês** (só o B3 e
centavos), ~US$ 665 do início (2026-12-14) ao fim do crédito atual (33% de US$ 2.000). Depois da franquia, ~US$ 93/mês
(~US$ 1.115/ano, 56% de um crédito renovado). A franquia cobre **um** servidor B1ms com até 32 GB de disco e 32 GB de
backup: trocar o SKU, ligar HA, criar outro servidor ou aumentar o disco passa a cobrar. Avisos do orçamento mantidos (o
de US$ 75 dispara com ~US$ 15 fora do normal).

**Revisão 7 (2026-12-28, moeda dos avisos):** o orçamento conta na moeda da cobrança, **reais**, não em dólar: os avisos de
75, 100, 125 e 140 saem em R$, abaixo do gasto normal. Mantidos, e somado um segundo orçamento
(`orcamento-geas-prod-reais`, base R$ 800) com avisos em **R$ 400, 600 e 800**.

## 2. Requirements

| Atributo | Valor | Origem |
|---|---|---|
| Classificação | Produção, uso interno, econômica | usuário, 2026-11-21 |
| Escala | Pequena, 1 instância sempre ligada (B1) | usuário, 2026-11-21; revisto em 2026-12-14 (opção C) |
| Região | `brazilsouth` | usuário, 2026-11-21 |
| Rede | Privada (VNet própria, Postgres sem endereço público) | usuário, 2026-11-21 |
| Volume âncora | ~1.000 lançamentos/ano, 80 associados (150 pessoas com responsáveis), 1.300 linhas de inventário, até 20 usuários | usuário, 2026-11-21 e 22 |
| Orçamento | Dentro do crédito Nonprofit (renovação manual anual) | já decidido |
| Início dos dados | 2027, sem histórico nem migração de dados | usuário, 2026-11-22 |
| Dados | Pessoais, inclusive de menores; financeiros do grupo | código |
| Assinatura | `Azure subscription` (`2ddec768-cb41-40f2-97f1-c8b8e6f59172`), tenant do grupo, tipo Sponsored (crédito Nonprofit resgatado) | conferido em 2026-12-14 |

### Policy Constraints

Conferidas em 2026-12-14: só a atribuição padrão do Defender (`ASC Default`), sem negação de região, SKU ou tipo de recurso.

## 3. Components Detected

| Componente | Tipo | Tecnologia | Caminho |
|---|---|---|---|
| gestao | SSR Web App | Next.js 16, Node 24 | `apps/gestao` |
| ui | biblioteca interna | React, TS sem build | `packages/ui` |
| banco | relacional | PostgreSQL 17, RLS | `apps/gestao/db` |
| comprovantes | arquivos (toggle desligado) | Blob Storage | `apps/gestao/lib/server/files.ts` |

## 4. Estimativa de uso (revisão 2, 2026-11-22)

Premissas, cenários e tabela por módulo: `docs/estimativa-azure.md`. Aqui, só o que afeta a engenharia.

### 4.1 Medido

Build standalone isolado, Chromium, Postgres 17 em WASM como superusuário, 5 anos sintéticos nos volumes do grupo, Mac M4.

| Métrica | Valor |
|---|--:|
| HTTP por tela, sem rolar | média 49 (27 a 72) |
| **Materiais rolado até o fim (1.300 linhas)** | **1.293 HTTP, 1,89 s de CPU** |
| **Movimentações rolado até o fim (1.000 no ano)** | **1.838 HTTP, 2,66 s de CPU** |
| Idem com `prefetch={false}` nos links de linha (só na cópia de medição) | 19 e 49 HTTP; 0,22 e 0,27 s |
| 20 requisições simultâneas, heap de 512 MB | 460 em 77 s, zero falhas, pico 568 MB |
| Sem limite de heap (medição anterior) | pico 1.046 MB |
| Banco | 14,7 MB + ~4,3 MB/ano (36,3 MB em 5 anos) |

### 4.2 Depois de desligar o prefetch (aplicado em 2026-11-22)

Contado no servidor (as contagens de 4.1 incluíam estáticos vindos do cache do navegador).

| Cenário | Antes | Depois |
|---|--:|--:|
| Sessão de 12 telas, navegador com cache | 317 | 15 |
| Sessão de 12 telas, primeira visita | 347 | 47 |
| Materiais rolado | 1.267 | 1 |
| Movimentações rolado | 1.840 | 11 |
| HTTP por mês (base) | ~259 mil | ~3.200 |

### 4.3 Outras medidas (2026-11-22)

Aplicadas e medidas na cópia isolada:
- **Compressão RSC:** `instrumentation.ts` + `lib/server/response-compression.ts` juntam os `flush` em 50 ms. Materiais por clique
  673 → 90 kB; sessão de 12 telas 1.273 → 403 kB; streaming preservado. Reconferir ao atualizar o Next.
- **`router.refresh()` repetido:** 12 removidos (10 conferidos no navegador; 2 são de comprovantes, com toggle desligado).
- **Logo e ícones:** importados, `immutable` por 1 ano; `/favicon.ico` 1 ano.

Não aplicadas: `staleTimes` (dado velho no financeiro), cache de páginas (RLS por pessoa), paginação de Materiais.

Inventário e associados entram por CSV em `/importar` (conversores `inventory:csv`, `associates:csv`): sem as ~43 h de digitação em janeiro.

### 4.4 Revisão 3 (2026-12-02)

| Mudança | Efeito no custo |
|---|---|
| Módulo Ações (~52 acessos/mês) | +17 h ligado; PDFs A3 da linha do tempo: medir memória em 1 GiB na etapa 4 |
| Registro rápido / app instalável (~40 registros/mês) | +7 h ligado |
| Pré-carga do service worker (`aquecer`: 4 telas do `/rapido` + mês das Ações, até a cada 15 min por aparelho, em todo carregamento completo) | ~1.600 requisições/mês e alguns segundos de CPU dentro de sessões já ligadas; não acorda a réplica sozinha |
| Fila sem sinal (reenvio a cada 30 s) | só com itens esperando e `navigator.onLine`; sem efeito |
| Job agendado `purge` (diário, 0,25 vCPU / 0,5 GiB) | < 1 min/dia, ~0,3% da franquia de vCPU-s |
| Recibos (assinaturas em `bytea`), Ações, `client_submissions` (sem limpeza) | banco +1 a 2 MB/ano; disco de 32 GB sobra |

Total: ~82 h/mês, folga de ~18 h na franquia; cenários acima disso: US$ 0,054 por hora extra (0,5 vCPU + 1 GiB).
Melhoria barata se a folga apertar: pré-carregar só no app instalado (`display-mode: standalone`) ou só para quem tem as telas.

As medidas de 4.1 a 4.4 continuam valendo para o app; com o App Service sempre ligado, "horas ligado" deixou de ser
custo (seção 4.5) e virou só uma medida de uso.

### 4.5 Custo fixo (opção C, preços de varejo em brazilsouth consultados em 2026-12-14)

| Item | US$/mês |
|---|--:|
| App Service B3 Linux (revisão 5; o B1 era 14,60) | 59,13 |
| Postgres B1ms (US$ 0,035/h) | 25,55 (0 na franquia até 2027-11-16) |
| Disco de 32 GB | 6,99 (0 na franquia até 2027-11-16) |
| DNS privado | 0,50 |
| Alertas (2 de métrica, 1 de log a cada 6 h) | ~0,70 |
| Key Vault, Storage, Log Analytics (dentro da franquia de 5 GB) | centavos |
| **Total** | **~92,87 (~60,33 na franquia)** |

Medido em 2026-12-15 (Cost Management, dia inteiro): B3 R$ 10,85 por 22,8 h (R$ 0,4755/h, câmbio implícito ~5,87),
Postgres "B1MS Compute - Free" 24 h a R$ 0, disco a R$ 0, DNS R$ 0,09, o resto em frações de centavo.

| Período | US$ | Parte do crédito |
|---|--:|--:|
| 2026-12-14 a 2027-11-16 (crédito atual, banco na franquia) | ~665 | 33% |
| Ano seguinte, se o crédito for renovado (banco pago) | ~1.115 | 56% |
| Teto aceito (US$ 150/mês por 12 meses) | 1.800 | 90% |

Não inclui impostos, câmbio nem plano de suporte (o crédito não paga suporte). Desenho anterior (Container Apps em VNet):
63,66 fixos, com balanceador 18,25 + 2 IPs 7,30 + ACR 5,07 no lugar do App Service.

## 5. Recipe e arquitetura

**Selected:** AZD (Bicep) só para a infraestrutura; app publicado por `infra/scripts/deploy-app.sh` (zip deploy do
pacote standalone), disparado pelo botão "Deploy Gestão" do GitHub Actions (manual, só `main` com CI verde, aprovação no
ambiente `producao`, login OIDC com identidade que só publica no app). **Stack:** App Service (código, sem contêiner).

| Componente | Serviço | Dimensionamento |
|---|---|---|
| gestao | App Service Linux, plano Basic | **B1** (1 núcleo, 1,75 GB), Node 24 LTS (suporte até 2028-04-30), Always On, health check `/login`, heap 768 MB, 1 instância |
| manutenção do banco | SSH no próprio app (`scripts/maintenance.mjs` vai no pacote) | credencial de administrador colada na sessão, nunca gravada no app |
| exclusão diária (`purge`) | pg_cron no Postgres | 06:15 UTC, job `geas-purge`, agendado pelo `setup` |
| banco | PostgreSQL Flexible 17 | B1ms, 32 GB, sem HA, backup 7 dias, pool 5, janela de manutenção domingo 04:00 UTC |
| comprovantes | StorageV2 | Standard LRS, sem chave compartilhada |
| segredos | Key Vault | Standard, purge protection; referências nas configurações do app |
| observabilidade | Log Analytics | teto de 0,15 GB/dia: console do app, plataforma, logs do Postgres; sem logs HTTP (a busca vai na URL) |
| alertas | Azure Monitor + grupo de ações por e-mail | app fora do ar (15 min), 5xx (> 5 em 15 min), exclusão diária com erro, orçamento US$ 60 |
| identidades | Managed Identity | a do app; a do deploy (credencial federada do GitHub, ambiente `producao`, Website Contributor só no app); quem roda o `azd provision` lê as senhas de manutenção no Key Vault |
| rede | VNet `10.20.0.0/24` | `/27` integração do App Service (`Microsoft.Web/serverFarms`), `/28` Postgres, zona DNS privada; só tráfego privado pela VNet (sem saída para a internet nela) |

Deploy e SSH só com Entra ID (usuário/senha de publicação e FTP desligados). Runbook: `apps/gestao/db/README.md`.

### 5.1 Por que não Container Apps (decisão de 2026-12-14)

| | A: Container Apps em VNet (desenho anterior) | C: App Service B1 (escolhido) |
|---|---|---|
| Custo | ~64/mês, cresce com horas ligado | ~48/mês, fixo |
| Partida a frio | sim (0–1 réplica) | não (Always On) |
| Deploy | sem queda (revisões) | **30–60 s fora do ar** (Basic não tem slots): deploy à noite |
| Jobs | Container Apps Job (agendado e manual) | pg_cron (`purge`) + SSH no app (manuais) |
| Separação da credencial de admin | só o Job lê | passa pelo container do app durante a sessão SSH (aceito pelo usuário) |
| `pg_dump` extra | Job `dump` para o Blob | fora: backups automáticos do Postgres |

Consideradas e descartadas: Container Apps sem VNet (Postgres público, ~38/mês); segundo app de manutenção no mesmo
plano; Container Instances na VNet (exige sub-rede `/24` exclusiva e NAT gateway para saída).

### Consequências da rede privada

- `setup`, `bootstrap` e conferências do banco rodam pelo SSH do app (`apps/gestao/db/README.md`).
- O site não lê o banco: a página Transparência usa a API pública do app (`/publico/*`), ligada em Configurações › Site.
- Sem carga histórica: dados de 2027 entram pelo próprio app (cadastros, CSV de associados, OFX, saldos em 01/01/2027).

### Riscos

| Risco | Resposta |
|---|---|
| ~~B1ms indisponível em brazilsouth~~ | **Resolvido em 2026-12-14:** B1ms liberado na assinatura em brazilsouth, sem restrição, PG 17, disco mínimo 32 GB, US$ 0,035/h. Alternativas: `docs/azure-alternativas-banco.md` |
| ~~Cota de App Service~~ | **Resolvido em 2026-12-14:** `Microsoft.Web` registrado; cota B1 em brazilsouth = 30 |
| Instância travada | Always On; health check em `/login`; com uma instância o App Service só a troca após 1 h, então o alerta "app fora do ar" avisa em 15 min; reiniciar pelo portal |
| Queda no deploy (sem slots) | deploy fora do horário de uso; slots só no Standard (bem mais caro) |
| Streaming do RSC pelo front-end do App Service | não documentado: telas navegam normalmente desde 2026-12-14; falta conferir pelos logs se a resposta chega em partes |
| PDF A3 e Início em 1 núcleo | **Medido na etapa 4 (2026-12-14):** PDF travava o servidor no B1. B3 + worker thread de PDF; teste local do pacote: Início em 0,4 s com 3 PDFs rodando |
| pg_cron: reinício para carregar, consulta do alerta | runbook manda reiniciar uma vez; conferir a consulta do alerta com uma falha provocada (etapa 4) |
| Credencial de admin no SSH | só na sessão (`read -rs`), nunca nas configurações; leitura do segredo só para quem opera |
| Crédito vence em 12 meses e cobra no cartão | orçamento na assinatura inteira (`infra/main.bicep`, bases R$ 125 e R$ 800): avisos reais em R$ 75, 100, 125, 140, 400, 600 e 800, para os Proprietários e `BUDGET_EMAILS`; lembrete 30 dias antes |
| Subnet não muda depois | `/27` comporta até 3 instâncias do B1 com folga |
| Um único servidor de banco, sem HA | restore ensaiado antes do corte; indisponibilidade aceita |

## 6. Provisioning Limit Checklist

O template exige esta tabela completa antes da aprovação final. Os recursos foram criados pelo `azd provision`
(etapa 3, 2026-12-14) sem esbarrar em cota; as linhas "pendente" abaixo ficaram sem conferência formal.

| Resource Type | Number to Deploy | Total After Deployment | Limit/Quota | Notes |
|---|--:|---|---|---|
| Microsoft.Web/serverfarms (B1 Linux) | 1 | 1 | 30 instâncias B1 em brazilsouth | conferido em 2026-12-14 |
| Microsoft.Web/sites | 1 | 1 | pendente | etapa 3 (`azd provision --preview`) |
| Microsoft.DBforPostgreSQL/flexibleServers | 1 | 1 | B1ms liberado | conferido em 2026-12-14; provedor a registrar |
| Microsoft.Storage/storageAccounts | 1 | pendente | pendente | provedor a registrar |
| Microsoft.KeyVault/vaults | 1 | pendente | pendente | provedor a registrar |
| Microsoft.ManagedIdentity/userAssignedIdentities | 1 | pendente | pendente | provedor a registrar |
| Microsoft.OperationalInsights/workspaces | 1 | pendente | pendente | provedor a registrar |
| Microsoft.Insights (actionGroups, metricAlerts, scheduledQueryRules) | 1 + 3 | pendente | pendente | provedor a registrar |
| Microsoft.Network/virtualNetworks | 1 | pendente | pendente | provedor a registrar |
| Microsoft.Network/privateDnsZones | 1 | pendente | pendente | provedor a registrar |

## 7. Execution Checklist

### Planejamento
- [x] Analisar workspace, escanear código, escolher receita
- [x] Confirmar requisitos, região e rede
- [x] Estimar uso e dimensionar
- [x] Instalar `az` e `azd`
- [x] **Usuário aprova etapa 0**
- [x] **Usuário aprova etapa 1**
- [x] **Usuário aprova o plano final (após etapa 2)** (implícita: provisionou em 2026-12-14)

### Etapa 0: ajustes de desenvolvimento (aprovada em 2026-11-22, sem testes)
- [x] Validação do destino depois do login
- [x] Troca de conta Google no recadastro (`001_schema.sql`)
- [x] Renovar o cookie de sessão
- [x] `.env.example`, BACKLOG, `db/README.md` para rede privada
- [x] Commit e push da branch
- [x] PR e CI (PRs #8 a #11, mergeados)

Nenhum teste foi escrito nem executado para estes ajustes, por decisão do usuário.

### Ajustes de desenvolvimento propostos (aguardam o usuário)
- [x] `Link` sem prefetch em todo o app (`packages/ui/src/components/link.tsx`) e cache de `public/`
- [x] Compressão RSC, `router.refresh()` duplicado, cache de 1 ano de logo e ícones
- [ ] Paginação de Materiais (só se ficar lento)
- [x] Importador da planilha de inventário que sirva para produção (`/importar`, migration 010)

### Etapa 1: preparar artefatos (feita em 2026-11-22, sem login)
- [x] `output: "standalone"` e Dockerfile linux/amd64 com estáticos, `public` e fontes, usuário não root (`apps/gestao/Dockerfile`, alvo `app`, 99,5 MB)
- [x] Imagem do Job: `db.mjs`, schema inicial, criação do papel, bootstrap e dump (alvo `job`, `scripts/maintenance.mjs`, hook `infra/hooks/job-image.sh`)
- [x] Redirects com `appUrl()` no lugar de `request.url` (atrás do proxy a origem muda; feito em 2026-11-22)
- [x] Identidade gerenciada do Blob com `AZURE_CLIENT_ID` (lido pelo `DefaultAzureCredential`; definido no Bicep)
- [x] `azure.yaml` e Bicep (`infra/`), `az bicep build` e `lint` sem avisos
- [x] Testar a imagem com 1 GiB e 0,5 CPU no Docker, como `geas_app`: 20 telas e os 3 PDFs, 460 requisições com 20 simultâneas em 28 s, todas 200, pico de 394 MiB, sem OOM. Job: `status`, `migrate`, `setup` (criar e trocar senha), `bootstrap` e `pg_dump` num banco descartável

**Pronto quando:** imagem roda sob os limites sem OOM e o Bicep compila.

Etapa 1 foi feita para Container Apps; a revisão 4 (abaixo) trocou imagem, Job e ACR pelo pacote standalone no App Service.
Desvios: sem Application Insights (o app não tem instrumentação; logs só no Log Analytics). "Guardar 5 versões" no ACR
não existe no Basic (política de retenção é Premium): limpar à mão ou por script. Placeholder de imagem até o primeiro
`azd deploy` (porta 80; a do Gestão é 3000).

### Revisão 4: opção C (2026-12-14)
- [x] Comparar Container Apps (A), App Service (C) e intermediários; usuário escolheu C, jobs manuais pelo SSH
- [x] Conferir Node 24 no App Service Linux, recursos do Basic (VNet, Always On, certificado, health check), pg_cron no PG 17
- [x] Reescrever `infra/` (App Service, pg_cron, alertas), `azure.yaml`, `infra/scripts/deploy-app.sh`, `maintenance.mjs` (`cron`, sem `dump`), Dockerfile só com `app`
- [x] `az bicep build` e `lint` sem avisos; pacote montado e testado localmente (`/login` 200, scripts acham o driver)
- [x] Runbook (`apps/gestao/db/README.md`), estimativa (versão 5)
- [x] Deploy pelo GitHub (pedido do usuário): `.github/workflows/deploy.yml` + identidade federada no Bicep + `infra/scripts/github-setup.sh`

### Etapa 2: conferir a assinatura (exige login, ~1 h + esperas da Microsoft)
- [x] Ativar o crédito; login; confirmar assinatura com o usuário (2026-12-14; saldo a ver em microsoftazuresponsorships.com)
- [x] Políticas e capacidade do B1ms (2026-12-14)
- [x] `Microsoft.Web` e `Microsoft.Quota` registrados; cota B1 = 30 (2026-12-14)
- [x] Registrar os demais provedores (o `azd provision` registrou ao criar; seção 6 sem conferência formal das cotas)
- [x] Orçamento e alertas no Bicep (2026-12-14)
- [x] Aprovação final do plano

### Etapa 3: validar e provisionar (~meio dia)
- [x] `azd provision --preview` e `azd provision` (2026-12-14)
- [x] Reiniciar o Postgres (pg_cron), `infra/scripts/github-setup.sh`, deploy pelo botão, `setup` e `bootstrap` pelo SSH (2026-12-14)

### Etapa 4: homologar com dados fictícios (~meio dia + 1 semana de observação)
- [x] Login (2026-12-14, após corrigir o segredo do OAuth); carga fictícia pelo ZIP (nomes e nascimentos trocados)
- [x] Um fluxo por módulo, os 3 PDFs: primeira rodada no B1 lenta (PDF trava o servidor) → B3 + worker (#39) e paginação nova do react-pdf (#40); refeito em 2026-12-15, usuário considerou bom
- [x] Logs HTTP por URL ligados (#40) (`AppServiceHTTPLogs`; precisa também de `httpLoggingEnabled` no site) para medir telas e PDFs; desligados no Bicep em 2026-12-28: guardavam o cookie de sessão inteiro e os nomes buscados na URL. Não religar
- [ ] Vazamento de sessões nos logs, nesta ordem: (1) desligar `AppServiceHTTPLogs` em produção; (2) aplicar `db/changes/2026-12-28-9-encerrar-sessoes-e-registrar-exportacao.sql`, que encerra todas as sessões, logo depois do deploy que o traz (até lá as exportações falham); (3) os logs antigos expiram em 30 dias. (1) e (2) feitos em 2026-12-28; (3) por volta de 2027-01-27
- [x] Deploy pelo botão: 3 min 42 s (2026-12-15, run 49438260582)
- [x] CPU do B3 (2026-12-15): sem cota nem throttling (`cfs_quota_us -1`, `nr_throttled 0`), mas o núcleo é ~8× mais lento que um Mac M (bench de laço: 4,1 s contra 0,49 s); PDFs otimizados com o motor de paginação novo do react-pdf, layout contínuo igual (local: Pendências 1.170 → ~600 ms, Inventário 1.530 → ~920 ms, mês do Ações 700 → 350 ms); depois testar P0v3 por 1 h (opcional; desempenho atual aceito)
- [x] Telas: Início e Ações 2,5–6 s eram SQL (RLS chamando `can_read_*` por linha, `task_is_mine` refazendo as áreas por ação); local `task_rows` 270 → 8 ms, Início 400 → 90 ms. Aplicado em 2026-12-15: deploy do `e38e0232` (#41; o pacote anterior não tinha `apply`) e `maintenance.mjs apply` dos dois arquivos pelo SSH, na ordem. Usuário confirmou melhora no Início, Ações e troca de módulos; medição pelos logs não feita
- [ ] **Alertas (2026-12-15):**
  - "Fora do ar": app parado 20 min sem e-mail. Com o app parado não há `HealthCheckStatus` (sem dado, não 0) e alerta de métrica não dispara sem dado: ele só pega app rodando que responde mal. Falta decidir o teste de disponibilidade externo (Application Insights standard test em `/login`) e testar o alerta atual apontando o health check para um caminho 404 por ~20 min.
  - Exclusão diária: job temporário no pg_cron com `associates_purge_due(1)` falhou e o erro chegou ao Log Analytics em 2–4 min (`errorLevel_s = ERROR`, texto em `Message`). Mas um erro de dentro da função não cita o nome dela e o log não traz `STATEMENT`: a função passa a sair com a chave `exclusao_diaria_falhou` (`db/changes/2026-12-15-3-exclusao-diaria-erro.sql`) e o alerta procura a chave. Falta: deploy + `apply` + `azd provision`, juntos com as próximas mudanças; conferir se o e-mail do teste chegou.
- [ ] **Memória:** gerar a linha do tempo A3 do Ações algumas vezes e olhar a memória do App Service no portal
- [ ] Streaming do RSC pelos logs (opcional)
- [ ] Restore do backup em servidor temporário (custo pontual; pedir confirmação para criar e apagar)

### Deploy de 2026-12-28 (branch `deploy/2026-12-28`)

Ensaiado em banco descartável: schema da `main` + os 14 arquivos = `schema.sql` novo, e os níveis antigos viram permissões. O app novo não funciona no banco antigo, nem o antigo no novo: entre o deploy e o fim do passo 4 o Gestão fica fora do ar (minutos). De preferência à noite.

- [x] 1. Desligar `AppServiceHTTPLogs` em produção (guarda o cookie de sessão)
- [x] 2. PR com CI verde, merge (squash) na `main`, CI verde na `main` (#49; #50 corrigiu testes e2e que falhavam pela lentidão da CI)
- [x] 3. Anotar a hora (ponto de restauração do banco); Actions › Deploy Gestão › Run workflow e aprovar (run 52385888940, das 18:11 às 18:15 de Brasília: restaurar para antes das 18:11, até 2027-01-04)
- [x] 4. Banco, pelo SSH (`apps/gestao/db/README.md`), assim que o deploy terminar; para no primeiro erro:

  ```bash
  cd /home/site/wwwroot/apps/gestao
  read -rs DATABASE_ADMIN_URL && export DATABASE_ADMIN_URL
  for f in $(ls db/changes | sort | sed -n '/^2026-12-25-2/,$p'); do node scripts/maintenance.mjs apply "$f" || break; done
  ```

  São 14 linhas "Mudança aplicada"; a última é `2026-12-28-9`, que encerra todas as sessões. Se parar, repetir a partir do arquivo que falhou, nunca do começo
- [ ] 5. Conferir: entrar com o Google, Início, `/usuarios` (permissões de cada pessoa), `/espacos`, uma exportação, um PDF, `/publico/transparencia`. Só `/login` e `/publico/transparencia` conferidos (200); o usuário dispensou o resto
- [x] 6. `azd provision --preview`, revisar, `azd provision`: logs HTTP desligados no Bicep e alertas de custo de R$ 400, 600 e 800
- [ ] 7. Conferir o limite por IP: de uma rede só, mais de 200 pedidos em um minuto a `/privacidade` sem cookie dão 429, e outra rede (celular) continua abrindo. Dispensado pelo usuário em 2026-12-28, não testado

Voltar atrás depois do passo 4 pede as duas coisas: republicar o commit anterior e restaurar o banco para a hora do passo 3 num servidor novo.

### Etapa 5: corte (~1 dia)
- [x] Domínio `app.escoteirosalbert.com.br` (2026-12-16): CNAME + TXT `asuid.app`, hostname e certificado gerenciado do App Service (bind SNI pela API REST: `az webapp config ssl bind` quebra com `host_names` nulo), `APP_URL_CUSTOM` + `azd provision` (APP_URL e CORS do Blob), `github-setup.sh`; redirect do cliente OAuth trocado para o domínio novo
- [ ] Banco vazio (apagar fictícios com confirmação), primeiro administrador, cadastros de 2027
- [ ] Conferir saldos de abertura em 01/01/2027; lembrete de renovação do crédito
- [ ] Revisar custo após 30 dias

Esforços são estimativas de trabalho, não prazos. Deploy pelo GitHub Actions autorizado em 2026-12-14: só manual, com aprovação.

## 8. Files to Generate

| Arquivo | Para quê |
|---|---|
| `azure.yaml`, `infra/main.bicep`, `infra/resources.bicep`, `infra/main.parameters.json` | azd e infraestrutura |
| `infra/scripts/deploy-app.sh` | build, pacote standalone e zip deploy |
| `.github/workflows/deploy.yml`, `infra/scripts/github-setup.sh` | botão de deploy com aprovação e o ambiente `producao` |
| `apps/gestao/scripts/maintenance.mjs` | `setup`, `status`, `bootstrap`, `cron`, `purge` pelo SSH |
| `apps/gestao/next.config.ts` | standalone |
| `apps/gestao/Dockerfile` | só para testar o servidor sob limites localmente (o Azure não usa imagem) |

## 9. Next Steps

> Current (2026-12-15): etapa 4 quase concluída. Próximos, nesta ordem:
> 1. ~~DNS e domínio~~ (feito 2026-12-16).
> 2. Testar os alertas (~15 min) e a memória com o PDF A3.
> 3. Ensaiar o restore do backup em servidor temporário (confirmar antes de criar e de apagar).
> 4. Etapa 5: banco vazio, primeiro administrador, cadastros de 2027.
>
> Pool de conexões (`DATABASE_POOL_MAX`, padrão 5) e créditos de CPU do B1ms (métrica "CPU Credits Remaining") são os primeiros limites se o uso simultâneo crescer; subir o pool não precisa de deploy.

Perguntas em aberto:
1. Movimentações de material por ano e frequência de acesso (hoje suposições).
2. Quem administra o DNS de `escoteirosalbert.com.br` (CNAME de `app.` + TXT `asuid.app` de verificação do App Service).
4. Alertas (orçamento, app fora do ar, erros, exclusão diária): e-mail pessoal do Gustav em `BUDGET_EMAILS` (só no `azd env`, fora do git).
3. Quem é o contato principal do crédito Nonprofit.
