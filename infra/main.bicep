// Infraestrutura do Gestão no Azure (plano: .azure/deployment-plan.md, seção 5). Usado pelo azd (azure.yaml).
// Escopo de assinatura: cria o grupo de recursos e chama resources.bicep. Nada aqui é aplicado sem
// `azd provision --preview` revisado e aprovado (etapa 3 do plano).
targetScope = 'subscription'

@minLength(1)
@maxLength(20)
@description('Nome do ambiente do azd (ex.: prod). Entra no nome do grupo de recursos e nos sufixos.')
param environmentName string

@description('Região de tudo. brazilsouth: dados pessoais (inclusive de menores) ficam no país.')
param location string = 'brazilsouth'

@description('Login do administrador do Postgres (dono das tabelas; só a manutenção pelo SSH usa).')
param postgresAdminLogin string = 'geasadmin'

@secure()
@minLength(16)
@description('Senha do administrador do Postgres. Vai para o Key Vault; o app não lê.')
param postgresAdminPassword string

@secure()
@minLength(16)
@description('Senha do papel de login do app (geas_app). Aplicada no banco por `maintenance.mjs setup`.')
param appDbPassword string

@description('Client ID do cliente OAuth do Google (Aplicativo da Web, redirect <APP_URL>/auth/callback).')
param googleClientId string = ''

@secure()
@description('Client secret do cliente OAuth do Google.')
param googleClientSecret string

@description('Origem pública do app (ex.: https://app.escoteirosalbert.com.br). Vazio: o domínio padrão do App Service.')
param appUrl string = ''

@description('Plano do Postgres. Se o B1ms não estiver liberado, ver docs/azure-alternativas-banco.md (ex.: Standard_B2s).')
param postgresSku string = 'Standard_B1ms'

@allowed(['Burstable', 'GeneralPurpose', 'MemoryOptimized'])
@description('Camada do plano do Postgres (Burstable para a série B).')
param postgresTier string = 'Burstable'

@allowed(['B1', 'B2', 'B3'])
@description('Plano do App Service. B3 (4 núcleos, 7 GB, ~US$ 59/mês) desde a homologação de 2026-12-14.')
param appServiceSku string = 'B3'

@description('Base do primeiro orçamento mensal, na moeda da cobrança (reais): os avisos saem em 60/80/100/112% dela (R$ 75, 100, 125, 140).')
param budgetAmount int = 125

@description('Base do segundo orçamento mensal, em reais: os avisos saem em 50/75/100% dela (R$ 400, 600, 800; decidido em 2026-12-28).')
param budgetHighAmount int = 800

@description('E-mails dos alertas (orçamento, app fora do ar, erros, exclusão diária), separados por vírgula. Vazio: só os Proprietários da assinatura.')
param budgetEmails string = ''

@description('Primeiro dia do mês em que o orçamento começa (AAAA-MM-01). Fixo: mudar a data recria o histórico.')
param budgetStartDate string = '2026-12-01'

@description('Object ID de quem opera a manutenção (lê as senhas no Key Vault). Padrão: quem roda o azd provision.')
param operatorPrincipalId string = deployer().objectId

@description('Repositório do GitHub (dono/nome) que publica o app pelo ambiente `producao`. Vazio: sem deploy pelo GitHub.')
param githubRepository string = ''

var tags = { 'azd-env-name': environmentName, app: 'geas-gestao' }
var alertEmails = filter(map(split(budgetEmails, ','), e => trim(e)), e => !empty(e))

resource rg 'Microsoft.Resources/resourceGroups@2024-11-01' = {
  name: 'rg-geas-${environmentName}'
  location: location
  tags: tags
}

module resources 'resources.bicep' = {
  name: 'resources'
  scope: rg
  params: {
    environmentName: environmentName
    location: location
    tags: tags
    postgresAdminLogin: postgresAdminLogin
    postgresAdminPassword: postgresAdminPassword
    appDbPassword: appDbPassword
    googleClientId: googleClientId
    googleClientSecret: googleClientSecret
    appUrl: appUrl
    postgresSku: postgresSku
    appServiceSku: appServiceSku
    postgresTier: postgresTier
    alertEmails: alertEmails
    operatorPrincipalId: operatorPrincipalId
    githubRepository: githubRepository
  }
}

// Orçamento da assinatura inteira (pega também o que for criado fora deste template).
// Só avisa, não corta nada: o crédito Nonprofit é consumido sem limite de gastos e, vencido ou esgotado, vai ao cartão.
// O valor é na moeda da cobrança da assinatura (BRL), não em dólar.
// O Azure só aceita percentuais inteiros da base (com 125, R$ 75, 100, 125 e 140) e até 5 avisos por orçamento: por isso são dois.
var budgetAlerts = {
  real75: { threshold: 60, thresholdType: 'Actual' }
  real100: { threshold: 80, thresholdType: 'Actual' }
  real125: { threshold: 100, thresholdType: 'Actual' }
  real140: { threshold: 112, thresholdType: 'Actual' }
}
var budgetHighAlerts = {
  reais400: { threshold: 50, thresholdType: 'Actual' }
  reais600: { threshold: 75, thresholdType: 'Actual' }
  reais800: { threshold: 100, thresholdType: 'Actual' }
}

resource budget 'Microsoft.Consumption/budgets@2023-11-01' = {
  name: 'orcamento-geas-${environmentName}'
  properties: {
    category: 'Cost'
    amount: budgetAmount
    timeGrain: 'Monthly'
    timePeriod: { startDate: budgetStartDate }
    notifications: toObject(
      items(budgetAlerts),
      a => a.key,
      a => {
        enabled: true
        operator: 'GreaterThan'
        threshold: a.value.threshold
        thresholdType: a.value.thresholdType
        contactEmails: alertEmails
        contactRoles: ['Owner']
        locale: 'pt-br'
      }
    )
  }
}

resource budgetHigh 'Microsoft.Consumption/budgets@2023-11-01' = {
  name: 'orcamento-geas-${environmentName}-reais'
  properties: {
    category: 'Cost'
    amount: budgetHighAmount
    timeGrain: 'Monthly'
    timePeriod: { startDate: budgetStartDate }
    notifications: toObject(
      items(budgetHighAlerts),
      a => a.key,
      a => {
        enabled: true
        operator: 'GreaterThan'
        threshold: a.value.threshold
        thresholdType: a.value.thresholdType
        contactEmails: alertEmails
        contactRoles: ['Owner']
        locale: 'pt-br'
      }
    )
  }
}

// Saídas gravadas no ambiente do azd e lidas por infra/scripts/deploy-app.sh e pelo runbook. Nenhuma é segredo.
output AZURE_LOCATION string = location
output AZURE_RESOURCE_GROUP string = rg.name
output AZURE_APP_SERVICE_NAME string = resources.outputs.appName
output AZURE_APP_SERVICE_HOST string = resources.outputs.appDefaultHost
output AZURE_KEY_VAULT_NAME string = resources.outputs.vaultName
output AZURE_POSTGRES_NAME string = resources.outputs.postgresName
output AZURE_TENANT_ID string = tenant().tenantId
output AZURE_DEPLOY_CLIENT_ID string = resources.outputs.deployClientId
output AZURE_STORAGE_ACCOUNT_URL string = resources.outputs.storageAccountUrl
output APP_URL string = resources.outputs.appUrl
