// Recursos do Gestão num grupo de recursos (chamado por main.bicep). Decisões e custos: .azure/deployment-plan.md.
//
// Resumo das escolhas (opção C do plano, 2026-12-14):
// - App Service B1 Linux, Node 24, sempre ligado (Always On, sem partida a frio), deploy do pacote standalone por zip
//   (infra/scripts/deploy-app.sh); sem registro de imagens.
// - Rede privada: VNet própria; o Postgres não tem endereço público. O app sai para a VNet pela integração regional
//   (sem custo, sem balanceador nem IPs pagos). Só o tráfego privado vai pela VNet (vnetRouteAllEnabled: false): Google,
//   Key Vault e Storage saem direto, porque a sub-rede não tem saída para a internet.
// - Manutenção do banco (schema, papel do app, primeiro administrador) pelo SSH do próprio app, com a credencial de
//   administrador colada na sessão (lida do Key Vault por quem opera); o app nunca a recebe. A exclusão diária de
//   associados em quarentena roda no próprio Postgres (pg_cron, agendado pelo `setup`).
// - Sem segredos em texto nas configurações: referências ao Key Vault (RBAC, purge protection) resolvidas com a
//   identidade gerenciada do app, que lê só DATABASE_URL (papel geas_app, NOINHERIT, sujeito à RLS) e o secret do Google.
// - Storage sem chave compartilhada: o app emite SAS de delegação de usuário (lib/server/files.ts).
// - Alertas por e-mail: app fora do ar (health check), erros 5xx e falha da exclusão diária.
// - Deploy pelo GitHub (.github/workflows/deploy.yml): identidade própria com credencial federada (OIDC, sem senha) que
//   só o ambiente `producao` do repositório usa, com papel só sobre o app (nada de banco, Key Vault ou assinatura).

param environmentName string
param location string
param tags object
param postgresAdminLogin string
@secure()
param postgresAdminPassword string
@secure()
param appDbPassword string
param googleClientId string
@secure()
param googleClientSecret string
param appUrl string
param postgresSku string

@description('Plano do App Service (Basic Linux).')
param appServiceSku string
param postgresTier string
param alertEmails array
@description('Object ID de quem opera (lê as senhas no Key Vault para a manutenção). Vazio: ninguém recebe o papel.')
param operatorPrincipalId string
@description('Repositório do GitHub (dono/nome) cujo ambiente `producao` publica o app. Vazio: sem identidade de deploy.')
param githubRepository string

// Nomes globais com sufixo estável por assinatura + grupo + ambiente.
var token = toLower(uniqueString(subscription().id, resourceGroup().id, environmentName))
var names = {
  vnet: 'vnet-geas-${environmentName}'
  logs: 'log-geas-${environmentName}'
  plan: 'asp-geas-${environmentName}'
  app: 'app-geas-${environmentName}'
  appIdentity: 'id-geas-app-${environmentName}'
  deployIdentity: 'id-geas-deploy-${environmentName}'
  alerts: 'ag-geas-${environmentName}'
  vault: 'kv-geas-${take(token, 13)}'
  storage: 'stgeas${take(token, 16)}'
  postgres: 'psql-geas-${token}'
}

// Papéis internos do Azure (IDs fixos e públicos).
var roles = {
  blobDataContributor: 'ba92f5b4-2d11-453d-a403-e96b0029c9fe'
  blobDelegator: 'db58b8e5-c6ad-4a2a-8342-4190687cbf4a'
  keyVaultSecretsUser: '4633458b-17de-408a-b874-0445c86b69e6'
  owner: '8e3af657-a8ff-443c-a75c-2fe8c4bcb635'
  websiteContributor: 'de139f84-1756-47ae-9be6-808fbbe84772'
}

// ---------------------------------------------------------------------------------------------------------------------
// Rede: /27 delegada ao App Service (integração regional; 1 IP por instância, o B1 vai até 3), /28 delegada ao Postgres.
// Subnets não mudam de tamanho depois de usadas.

resource vnet 'Microsoft.Network/virtualNetworks@2024-05-01' = {
  name: names.vnet
  location: location
  tags: tags
  properties: {
    addressSpace: { addressPrefixes: ['10.20.0.0/24'] }
    subnets: [
      {
        name: 'snet-apps'
        properties: {
          addressPrefix: '10.20.0.0/27'
          delegations: [{ name: 'apps', properties: { serviceName: 'Microsoft.Web/serverFarms' } }]
        }
      }
      {
        name: 'snet-postgres'
        properties: {
          addressPrefix: '10.20.0.32/28'
          delegations: [{ name: 'postgres', properties: { serviceName: 'Microsoft.DBforPostgreSQL/flexibleServers' } }]
        }
      }
    ]
  }
}

resource appsSubnet 'Microsoft.Network/virtualNetworks/subnets@2024-05-01' existing = {
  parent: vnet
  name: 'snet-apps'
}

resource postgresSubnet 'Microsoft.Network/virtualNetworks/subnets@2024-05-01' existing = {
  parent: vnet
  name: 'snet-postgres'
}

resource postgresDns 'Microsoft.Network/privateDnsZones@2024-06-01' = {
  name: '${names.postgres}.private.postgres.database.azure.com'
  location: 'global'
  tags: tags
}

resource postgresDnsLink 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2024-06-01' = {
  parent: postgresDns
  name: 'vnet'
  location: 'global'
  properties: {
    registrationEnabled: false
    virtualNetwork: { id: vnet.id }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Observabilidade: console do app, eventos da plataforma e logs do Postgres. Teto diário para não estourar o crédito;
// o app não registra dados pessoais. Os logs HTTP ficam de fora (gravam o cookie de sessão e os nomes buscados na URL).

resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: names.logs
  location: location
  tags: tags
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
    workspaceCapping: { dailyQuotaGb: json('0.15') }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Identidade do app.

resource appIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: names.appIdentity
  location: location
  tags: tags
}

// ---------------------------------------------------------------------------------------------------------------------
// Postgres 17 (B1ms por padrão; alternativas em docs/azure-alternativas-banco.md), sem HA, backup de 7 dias, só pela VNet.
// Autenticação por senha (papéis do schema), TLS obrigatório.

resource postgres 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01' = {
  name: names.postgres
  location: location
  tags: tags
  sku: { name: postgresSku, tier: postgresTier }
  properties: {
    version: '17'
    administratorLogin: postgresAdminLogin
    administratorLoginPassword: postgresAdminPassword
    authConfig: { passwordAuth: 'Enabled', activeDirectoryAuth: 'Disabled' }
    storage: { storageSizeGB: 32, autoGrow: 'Disabled' }
    backup: { backupRetentionDays: 7, geoRedundantBackup: 'Disabled' }
    highAvailability: { mode: 'Disabled' }
    // domingo 04:00 UTC (01:00 em Brasília): longe da exclusão diária (06:15 UTC) e de quem usa o app
    maintenanceWindow: { customWindow: 'Enabled', dayOfWeek: 0, startHour: 4, startMinute: 0 }
    network: {
      delegatedSubnetResourceId: postgresSubnet.id
      privateDnsZoneArmResourceId: postgresDns.id
      publicNetworkAccess: 'Disabled'
    }
  }
  dependsOn: [postgresDnsLink]
}

resource database 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2024-08-01' = {
  parent: postgres
  name: 'geas'
  properties: { charset: 'UTF8', collation: 'en_US.utf8' }
}

// pg_cron para a exclusão diária (agendada por `maintenance.mjs setup`). shared_preload_libraries só vale depois de
// reiniciar o servidor (runbook, apps/gestao/db/README.md). Uma configuração por vez: o servidor recusa escritas paralelas.
resource pgExtensions 'Microsoft.DBforPostgreSQL/flexibleServers/configurations@2024-08-01' = {
  parent: postgres
  name: 'azure.extensions'
  properties: { value: 'PG_CRON', source: 'user-override' }
  dependsOn: [database]
}

resource pgPreload 'Microsoft.DBforPostgreSQL/flexibleServers/configurations@2024-08-01' = {
  parent: postgres
  name: 'shared_preload_libraries'
  properties: { value: 'pg_cron,pg_stat_statements', source: 'user-override' }
  dependsOn: [pgExtensions]
}

resource postgresDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'logs'
  scope: postgres
  properties: {
    workspaceId: logs.id
    logs: [{ category: 'PostgreSQLLogs', enabled: true }]
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Endereço público do app: domínio próprio (etapa 5) ou o padrão do App Service.

var appHost = '${names.app}.azurewebsites.net'
var publicUrl = empty(appUrl) ? 'https://${appHost}' : appUrl

// ---------------------------------------------------------------------------------------------------------------------
// Armazenamento: comprovantes (navegador envia e baixa por SAS curta). Sem chave compartilhada, sem blob público,
// TLS 1.2. O CORS libera só a origem do app. Backups ficam com o próprio Postgres (7 dias, restauração a qualquer ponto).

resource storage 'Microsoft.Storage/storageAccounts@2024-01-01' = {
  name: names.storage
  location: location
  tags: tags
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false
    allowSharedKeyAccess: false
    defaultToOAuthAuthentication: true
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    publicNetworkAccess: 'Enabled'
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2024-01-01' = {
  parent: storage
  name: 'default'
  properties: {
    // O backup do Postgres não leva os arquivos: esta é a única volta de um anexo apagado por engano.
    deleteRetentionPolicy: { enabled: true, days: 90 }
    containerDeleteRetentionPolicy: { enabled: true, days: 90 }
    cors: {
      corsRules: [
        {
          allowedOrigins: [publicUrl]
          allowedMethods: ['GET', 'PUT', 'HEAD', 'OPTIONS']
          allowedHeaders: ['*']
          exposedHeaders: ['*']
          maxAgeInSeconds: 3600
        }
      ]
    }
  }
}

resource receipts 'Microsoft.Storage/storageAccounts/blobServices/containers@2024-01-01' = {
  parent: blobService
  name: 'comprovantes'
  properties: { publicAccess: 'None' }
}

// App: dados só em `comprovantes` + chave de delegação (SAS) na conta.
resource appReceiptsWriter 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(receipts.id, appIdentity.id, roles.blobDataContributor)
  scope: receipts
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.blobDataContributor)
    principalId: appIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource appBlobDelegator 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(storage.id, appIdentity.id, roles.blobDelegator)
  scope: storage
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.blobDelegator)
    principalId: appIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Key Vault (RBAC, purge protection). O app lê só os segredos de que precisa (papel no escopo do segredo); quem opera lê
// as senhas de administrador e do app para a manutenção pelo SSH.

resource vault 'Microsoft.KeyVault/vaults@2024-11-01' = {
  name: names.vault
  location: location
  tags: tags
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    enablePurgeProtection: true
    publicNetworkAccess: 'Enabled'
  }
}

var postgresHost = postgres.properties.fullyQualifiedDomainName
var databaseUrl = 'postgres://geas_app:${uriComponent(appDbPassword)}@${postgresHost}:5432/${database.name}?sslmode=verify-full'
var databaseAdminUrl = 'postgres://${uriComponent(postgresAdminLogin)}:${uriComponent(postgresAdminPassword)}@${postgresHost}:5432/${database.name}?sslmode=verify-full'

resource secretDatabaseUrl 'Microsoft.KeyVault/vaults/secrets@2024-11-01' = {
  parent: vault
  name: 'database-url'
  properties: { value: databaseUrl }
}

resource secretGoogle 'Microsoft.KeyVault/vaults/secrets@2024-11-01' = {
  parent: vault
  name: 'google-client-secret'
  // o Key Vault não aceita segredo vazio: até haver cliente OAuth, fica um marcador (o login responde com erro)
  properties: { value: empty(googleClientSecret) ? 'nao-configurado' : googleClientSecret }
}

resource secretDatabaseAdminUrl 'Microsoft.KeyVault/vaults/secrets@2024-11-01' = {
  parent: vault
  name: 'database-admin-url'
  properties: { value: databaseAdminUrl }
}

resource secretAppDbPassword 'Microsoft.KeyVault/vaults/secrets@2024-11-01' = {
  parent: vault
  name: 'app-db-password'
  properties: { value: appDbPassword }
}

resource appReadsDatabaseUrl 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(secretDatabaseUrl.id, appIdentity.id, roles.keyVaultSecretsUser)
  scope: secretDatabaseUrl
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.keyVaultSecretsUser)
    principalId: appIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource appReadsGoogle 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(secretGoogle.id, appIdentity.id, roles.keyVaultSecretsUser)
  scope: secretGoogle
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.keyVaultSecretsUser)
    principalId: appIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

// Quem opera: só as duas senhas da manutenção (Proprietário da assinatura não lê segredos sem papel no Key Vault).
resource operatorReadsAdminUrl 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (!empty(operatorPrincipalId)) {
  name: guid(secretDatabaseAdminUrl.id, operatorPrincipalId, roles.keyVaultSecretsUser)
  scope: secretDatabaseAdminUrl
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.keyVaultSecretsUser)
    principalId: operatorPrincipalId
    principalType: 'User'
  }
}

resource operatorReadsAppPassword 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (!empty(operatorPrincipalId)) {
  name: guid(secretAppDbPassword.id, operatorPrincipalId, roles.keyVaultSecretsUser)
  scope: secretAppDbPassword
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.keyVaultSecretsUser)
    principalId: operatorPrincipalId
    principalType: 'User'
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// App Service: plano Basic Linux (B3 = 4 núcleos, 7 GB, preço fixo; homologação de 2026-12-14: o B1 travava com PDFs
// e cinco pessoas) e o app Node 24 com o pacote standalone. Os PDFs rodam numa worker thread (lib/server/reports.ts).

resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: names.plan
  location: location
  tags: tags
  kind: 'linux'
  sku: { name: appServiceSku, tier: 'Basic', capacity: 1 }
  properties: { reserved: true }
}

resource app 'Microsoft.Web/sites@2024-04-01' = {
  name: names.app
  location: location
  tags: tags
  kind: 'app,linux'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${appIdentity.id}': {} }
  }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false
    keyVaultReferenceIdentity: appIdentity.id
    virtualNetworkSubnetId: appsSubnet.id
    siteConfig: {
      linuxFxVersion: 'NODE|24-lts'
      // o pacote (infra/scripts/deploy-app.sh) é a raiz do standalone: o servidor fica em apps/gestao/server.js
      appCommandLine: 'node apps/gestao/server.js'
      alwaysOn: true
      // página pública que não depende de sessão nem do banco; o health check não segue redirecionamentos. Com uma
      // instância só, o App Service a troca só após 1 h doente: o alerta app-fora-do-ar avisa antes (15 min)
      healthCheckPath: '/login'
      httpLoggingEnabled: false
      http20Enabled: true
      minTlsVersion: '1.2'
      scmMinTlsVersion: '1.2'
      ftpsState: 'Disabled'
      vnetRouteAllEnabled: false
      appSettings: [
        { name: 'DATABASE_URL', value: '@Microsoft.KeyVault(SecretUri=${secretDatabaseUrl.properties.secretUri})' }
        { name: 'DATABASE_POOL_MAX', value: '5' }
        { name: 'APP_URL', value: publicUrl }
        { name: 'GOOGLE_CLIENT_ID', value: googleClientId }
        { name: 'GOOGLE_CLIENT_SECRET', value: '@Microsoft.KeyVault(SecretUri=${secretGoogle.properties.secretUri})' }
        { name: 'AZURE_STORAGE_ACCOUNT_URL', value: storage.properties.primaryEndpoints.blob }
        { name: 'AZURE_CLIENT_ID', value: appIdentity.properties.clientId }
        { name: 'NODE_ENV', value: 'production' }
        { name: 'NEXT_TELEMETRY_DISABLED', value: '1' }
        // o Next escuta em HOSTNAME:PORT (PORT vem do App Service)
        { name: 'HOSTNAME', value: '0.0.0.0' }
        // A imagem Node pode gastar mais de um minuto com certificados e extração antes de iniciar o Next.
        { name: 'WEBSITES_CONTAINER_START_TIME_LIMIT', value: '230' }
        // 7 GB no B3, com SO e o Kudu: heap de 2 GB na thread principal (no B1, medido: pico de 394 MiB com heap de 512);
        // a worker de PDF tem o próprio limite (lib/server/reports.ts)
        { name: 'NODE_OPTIONS', value: '--max-old-space-size=2048' }
        // o pacote já vem buildado; nada de npm install/build no servidor
        { name: 'SCM_DO_BUILD_DURING_DEPLOYMENT', value: 'false' }
      ]
    }
  }
  dependsOn: [appReadsDatabaseUrl, appReadsGoogle]
}

// Deploy e SSH só com login do Entra ID (sem usuário e senha de publicação nem FTP).
resource appFtpCredentials 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-04-01' = {
  parent: app
  name: 'ftp'
  properties: { allow: false }
}

resource appScmCredentials 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-04-01' = {
  parent: app
  name: 'scm'
  properties: { allow: false }
}

// Deploy pelo GitHub: o token OIDC do job no ambiente `producao` vira login desta identidade (sem segredo guardado).
resource deployIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = if (!empty(githubRepository)) {
  name: names.deployIdentity
  location: location
  tags: tags
}

resource deployFederation 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = if (!empty(githubRepository)) {
  parent: deployIdentity
  name: 'github-producao'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${githubRepository}:environment:producao'
    audiences: ['api://AzureADTokenExchange']
  }
}

resource deployCanPublish 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (!empty(githubRepository)) {
  name: guid(app.id, names.deployIdentity, roles.websiteContributor)
  scope: app
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.websiteContributor)
    principalId: deployIdentity!.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource appDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'logs'
  scope: app
  properties: {
    workspaceId: logs.id
    logs: [
      { category: 'AppServiceConsoleLogs', enabled: true }
      { category: 'AppServicePlatformLogs', enabled: true }
      // nunca ligar os logs HTTP: gravam o cookie de sessão inteiro (quem lê o log entra como a pessoa) e a URL, com os
      // nomes buscados. O tempo dos PDFs sai no console
      { category: 'AppServiceHTTPLogs', enabled: false }
    ]
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Alertas por e-mail (os mesmos destinatários do orçamento; vazio: só os Proprietários da assinatura).

resource alertGroup 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: names.alerts
  location: 'global'
  tags: tags
  properties: {
    groupShortName: 'geas'
    enabled: true
    emailReceivers: [
      for (email, i) in alertEmails: { name: 'email-${i}', emailAddress: email, useCommonAlertSchema: true }
    ]
    armRoleReceivers: [{ name: 'proprietarios', roleId: roles.owner, useCommonAlertSchema: true }]
  }
}

// App fora do ar: health check abaixo de 100% por 15 minutos.
resource alertHealth 'Microsoft.Insights/metricAlerts@2018-03-01' = {
  name: 'app-fora-do-ar-${environmentName}'
  location: 'global'
  tags: tags
  properties: {
    description: 'O health check do Gestão (/login) falhou nos últimos 15 minutos.'
    severity: 1
    enabled: true
    scopes: [app.id]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT15M'
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
      allOf: [
        {
          name: 'saude'
          criterionType: 'StaticThresholdCriterion'
          metricName: 'HealthCheckStatus'
          metricNamespace: 'Microsoft.Web/sites'
          operator: 'LessThan'
          threshold: 100
          timeAggregation: 'Average'
        }
      ]
    }
    actions: [{ actionGroupId: alertGroup.id }]
  }
}

// Erros do servidor: mais de 5 respostas 5xx em 15 minutos.
resource alert5xx 'Microsoft.Insights/metricAlerts@2018-03-01' = {
  name: 'app-erros-5xx-${environmentName}'
  location: 'global'
  tags: tags
  properties: {
    description: 'O Gestão respondeu com erro de servidor (5xx) mais de 5 vezes em 15 minutos.'
    severity: 2
    enabled: true
    scopes: [app.id]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT15M'
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
      allOf: [
        {
          name: 'erros'
          criterionType: 'StaticThresholdCriterion'
          metricName: 'Http5xx'
          metricNamespace: 'Microsoft.Web/sites'
          operator: 'GreaterThan'
          threshold: 5
          timeAggregation: 'Total'
        }
      ]
    }
    actions: [{ actionGroupId: alertGroup.id }]
  }
}

// Exclusão diária (pg_cron, 06:15 UTC) com erro. O erro de dentro da função não cita o nome dela e o log do Azure não
// traz a linha STATEMENT: a função sai sempre com a chave exclusao_diaria_falhou (db/init/schema.sql). Conferido no
// servidor real em 2026-12-15: errorLevel_s e Message existem e o erro chega em 2–4 min.
resource alertPurge 'Microsoft.Insights/scheduledQueryRules@2023-03-15-preview' = {
  name: 'exclusao-diaria-falhou-${environmentName}'
  location: location
  tags: tags
  properties: {
    description: 'A exclusão diária de associados em quarentena (pg_cron, associates_purge_due) terminou com erro.'
    severity: 2
    enabled: true
    scopes: [logs.id]
    evaluationFrequency: 'PT6H'
    windowSize: 'PT6H'
    criteria: {
      allOf: [
        {
          // As colunas específicas do PostgreSQL aparecem quando chegam os primeiros logs.
          query: '''
            AzureDiagnostics
            | where ResourceProvider == "MICROSOFT.DBFORPOSTGRESQL" and Category == "PostgreSQLLogs"
            | where column_ifexists("errorLevel_s", "") in ("ERROR", "FATAL")
            | where column_ifexists("Message", "") has_any ("exclusao_diaria_falhou", "associates_purge_due")
            '''
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: { actionGroups: [alertGroup.id] }
  }
  dependsOn: [postgresDiagnostics]
}

output appName string = app.name
output deployClientId string = empty(githubRepository) ? '' : deployIdentity!.properties.clientId
output appDefaultHost string = app.properties.defaultHostName
output vaultName string = vault.name
output postgresName string = postgres.name
output storageAccountUrl string = storage.properties.primaryEndpoints.blob
output appUrl string = publicUrl
