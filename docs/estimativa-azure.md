# Gestão do Grupo Escoteiro Albert Schweitzer: hospedagem, uso e custo previsto

Estimativa de 14/12/2026, **versão 5**, para os voluntários do grupo.

> **O que mudou na versão 5:** o sistema passa a rodar num servidor pequeno **sempre ligado** (App Service), em vez de um serviço que desliga quando ninguém usa (Container Apps). O custo cai de cerca de **US$ 64 para cerca de US$ 48 por mês**, o primeiro acesso deixa de demorar alguns segundos e o uso deixa de mexer na conta. A contrapartida: cada atualização do sistema o deixa fora do ar por cerca de 1 minuto, e por isso as atualizações serão feitas à noite. O crédito da Microsoft já está ativo e o banco pequeno está liberado em São Paulo.
>
> Versão 4 (02/12/2026): entraram o módulo Ações, o Registro rápido pelo celular, os recibos de doação e a exclusão automática de associados após a quarentena.

## Em resumo

- **O que é:** o Gestão é o sistema interno do grupo, com Financeiro, Inventário, Associados e Ações. Hoje ele está em desenvolvimento e **ainda não está no ar**.
- **Onde ficaria:** na nuvem da Microsoft (Azure), com os dados em São Paulo.
- **Quando começa:** todos os dados começam em **2027**. Não serão importados anos anteriores.
- **Quanto custa:** cerca de **US$ 48 por mês**, ou **US$ 580 por ano**, sempre o mesmo valor, use-se muito ou pouco.
- **Quem paga:** o crédito de **US$ 2.000 por ano** que a Microsoft dá a organizações sem fins lucrativos, já ativo para o grupo até novembro de 2027. O sistema usaria cerca de **29%** dele. Se o crédito não for renovado, o valor sai do cartão cadastrado.
- **O que falta:** nada foi criado ainda. Falta revisar a configuração, criar os serviços, testar com dados fictícios e cadastrar os dados de 2027.

## O que o sistema faz

| Módulo | Para quê |
|---|---|
| Financeiro | Lançamentos, extrato bancário, mensalidades, prestação de contas |
| Inventário | Materiais do grupo, onde estão, em que estado e o que entrou ou saiu |
| Associados | Jovens, adultos e responsáveis, controle de pendências e relatórios |
| Ações | Programa de Grupo: eventos, ações do ano, acompanhamento mês a mês, linha do tempo |
| Registro rápido | Telas de celular para lançar despesa, retirar material, cadastrar material ou associado e marcar o acompanhamento das ações; sem sinal, o registro fica no aparelho e é enviado quando a conexão volta |

Contatos, documentos e fichas de saúde **continuam no Paxtu**. O Gestão guarda nomes, datas, vínculos, situação de cada pendência e os dados financeiros do grupo.

O site público do grupo não muda e não entra nesta conta.

## Serviços e preços

Valores em dólar, por mês, na região de São Paulo.

| Serviço | Para que serve | Configuração | Preço |
|---|---|---|--:|
| App Service | Executa o sistema, sempre ligado | 1 processador, 1,75 GB de memória (B1) | 14,60 |
| Azure Database for PostgreSQL | Banco de dados | 1 processador, 2 GB de memória (B1ms) | 25,55 |
| Disco do banco | Espaço para os dados | 32 GB, o menor disponível | 6,99 |
| DNS privado | Permite ao sistema achar o banco na rede privada | 1 | 0,50 |
| Alertas | Avisam por e-mail se o sistema cair, der erros ou a exclusão automática falhar | 3 alertas | cerca de 0,70 |
| Log Analytics | Registro de erros e funcionamento | Teto de 0,15 GB por dia, dentro da franquia de 5 GB | 0 dentro da franquia |
| Key Vault | Cofre das senhas do sistema | Padrão | centavos |
| Blob Storage | Comprovantes, recurso hoje desligado | Cerca de 1 GB por ano, se ligado | centavos |
| **Total previsto** | | | **cerca de 48,34** |

O login usa a conta Google de cada pessoa, sem custo. Só entra quem o administrador do grupo cadastrar.

A rede privada (o banco não fica acessível pela internet) não tem custo à parte nesta configuração. Na anterior, ela custava cerca de US$ 26 por mês.

## Quanto vamos usar

### Números do grupo

| Dado | Quantidade |
|---|--:|
| Lançamentos financeiros por ano | cerca de 1.000 |
| Associados | cerca de 80 |
| Pessoas, contando responsáveis | cerca de 150 |
| Linhas de inventário, hoje em planilha | cerca de 1.300 |
| Usuários do sistema | no máximo 20 |

### O que ainda é suposição

- Cada um dos 20 usuários entra 2 vezes por semana.
- 800 linhas de extrato e 800 registros de mensalidade por ano.
- 1.000 movimentações de material por ano, já com os acertos da conferência anual.
- 240 alterações de associados por ano.
- A lista de Movimentações do Financeiro é rolada até o fim 800 vezes por ano.
- Ações: 12 chefes e dirigentes marcam o acompanhamento uma vez por semana (cerca de 52 acessos por mês, 5 telas cada).
- Registro rápido: 40 registros por mês pelo celular, acessos curtos (cerca de 10 minutos ligados cada).
- Os usuários de Ações e do Registro rápido estão entre os mesmos 20 (se forem mais, ver "E se usarmos mais?").

### Requisições por mês

Uma requisição é cada pedido que o navegador faz ao sistema. Cada tela gera cerca de 1,25, e rolar um ano de lançamentos, mais 10.

| Origem | Telas por mês | Requisições por mês |
|---|--:|--:|
| Financeiro | 567 | 1.375 |
| Inventário | 417 | 521 |
| Associados | 152 | 190 |
| Ações | 260 | 325 |
| Registro rápido | 80 | 100 |
| Início e login | 347 | 434 |
| Arquivos do sistema (cada pessoa baixa uma vez por mês) | | 700 |
| App instalável: pré-carga das telas que abrem sem sinal (até 6 por acesso, no máximo a cada 15 minutos) | | 1.600 |
| **Total** | **cerca de 1.822** | **cerca de 5.250** |

O tráfego de internet de todos os usuários caiu de cerca de 390 MB para cerca de 60 MB por mês.

### Uso não muda a conta

O servidor fica ligado o tempo todo por um preço fixo, então o número de acessos e de horas de uso não altera o custo. O limite passa a ser a capacidade do servidor: 20 acessos ao mesmo tempo foram testados sem falhas num servidor menor que este. Se os relatórios em PDF ficarem lentos, o próximo tamanho (B2, com o dobro de processador e memória) custa cerca de US$ 15 a mais por mês.

A exclusão diária de associados em quarentena roda dentro do próprio banco, de madrugada, sem custo.

## Como será 2027

| Período | O que muda | Custo no mês |
|---|---|--:|
| Janeiro | Saldos iniciais, cadastros por planilha (CSV) e plano de ações | 48,34 |
| Fevereiro a dezembro | Uso normal (mensalidades de março a dezembro) | 48,34 |
| **Ano de 2027** | | **cerca de 580** |

**Inventário e associados:** a planilha do inventário (Doc 31) e as dos associados (Docs 10, 13, 14 e 22) agora entram pela tela Importar, em CSV, sem digitar as 1.300 linhas (eram cerca de 43 horas de trabalho voluntário em janeiro). Digitar à mão não muda o custo.

Cada mês em que os serviços ficarem criados antes de janeiro de 2027 acrescenta cerca de US$ 48.

Para começar em 2027, o grupo precisa reunir:

1. O saldo de cada conta em 01/01/2027.
2. A relação de associados ativos, seções e responsáveis.
3. A contagem dos materiais existentes.
4. O valor da mensalidade de 2027 e as isenções.
5. As dívidas ainda em aberto, se o grupo quiser acompanhá-las no sistema.

### Espaço ocupado no banco

| Fim de | 2027 | 2028 | 2029 | 2030 | 2031 |
|---|--:|--:|--:|--:|--:|
| Tamanho aproximado | 19 MB | 24 MB | 28 MB | 32 MB | 36 MB |

O disco de 32 GB sobra por muitos anos.

## E se usarmos mais?

| Cenário | Por mês | Por ano | Parte do crédito |
|---|--:|--:|--:|
| 20 pessoas, 2 vezes por semana (previsto) | 48,34 | 580 | 29% |
| 20 pessoas, todos os dias | 48,34 | 580 | 29% |
| Sistema ocupado o tempo todo (por exemplo, robôs da internet acessando) | 48,34 | 580 | 29% |
| Servidor maior (B2), se os relatórios ficarem lentos | cerca de 63 | cerca de 760 | 38% |

## Escolhas feitas

| Escolha | Motivo | Contrapartida |
|---|---|---|
| Dados em São Paulo | Há dados de menores: ficam no Brasil e o acesso é mais rápido | O banco custa cerca do dobro do preço nos Estados Unidos |
| Banco em rede privada | O banco não fica acessível pela internet | O relatório de transparência do site passa a ser exportado manualmente |
| Servidor sempre ligado | Custo fixo e menor, sem espera no primeiro acesso | Cada atualização do sistema o deixa fora do ar por cerca de 1 minuto (feita à noite) |
| Manutenção do banco pelo próprio servidor | Sem serviço extra pago | A senha de administrador do banco é usada só durante a manutenção, por quem cuida do sistema |
| Um único servidor de banco | Menor custo | Se houver falha, o sistema fica fora do ar até voltar |
| Cópia de segurança de 7 dias | Incluída no serviço | Não dá para restaurar um ponto com mais de 7 dias |
| Alertas por e-mail | Saber logo se o sistema cair ou der erro | Nenhuma |

## Cuidados com o crédito

- O crédito do [programa da Microsoft para organizações sem fins lucrativos](https://nonprofit.microsoft.com) foi ativado em 16/11/2026.
- Ele vale por 12 meses e a **renovação é manual**. Se vencer, **a cobrança vai para o cartão cadastrado**.
- O saldo não passa de um ano para o outro e não paga planos de suporte.
- Há um alerta de orçamento de US$ 60 por mês (acima do custo previsto, com folga) e haverá um lembrete 30 dias antes do vencimento (16/11/2027). O alerta avisa, mas não interrompe a cobrança.

## O que precisamos dos voluntários

| Quem | O que confirmar |
|---|---|
| Tesouraria | Contas, saldos de abertura, linhas de extrato por ano, mensalidade e isenções |
| Responsável pelo material | Movimentações por ano e a planilha de inventário atualizada para importar |
| Coordenação do Programa de Grupo | Quantos chefes e dirigentes vão marcar o acompanhamento das ações, e com que frequência |
| Secretaria | Lista de ativos, seções e responsáveis |
| Diretoria | Quem serão os até 20 usuários e quem renova o crédito em 2027 |
| Responsável pelo site | Quem administra o endereço `escoteirosalbert.com.br` |

## Como calculamos

- **Preços:** tabela pública do Azure para a região Brazil South, consultada em 14/12/2026, com mês de 730 horas. Não incluem impostos, IOF, câmbio nem reajustes. Para converter em reais, multiplique pela cotação do dia.
- **Medição:** o sistema foi executado num computador de desenvolvimento, com cinco anos de dados fictícios. Foram medidas 13 telas, as listas roladas até o fim, 20 acessos simultâneos (sem falhas) e 3 relatórios (requisições, memória e crescimento do banco).
- **Contas:** Financeiro = 4 telas por lançamento, 1,5 por linha de extrato, 1 por mensalidade e 800 consultas. Inventário = 4 por movimentação e 1.000 consultas. Associados = 3 por alteração e 1.100 consultas. Início = 2 por acesso. Ações = 5 por acesso. Registro rápido = 2 por registro. Janeiro soma o lançamento dos saldos, a conferência das planilhas importadas e o cadastro do plano de ações.
- **Limites:** gravações foram estimadas, não medidas. A velocidade no Azure não foi medida (será no teste com dados fictícios). Registros de erro foram estimados dentro da franquia.
- **Referências da Microsoft:** [preços do App Service](https://azure.microsoft.com/pricing/details/app-service/linux/), [rede privada do App Service](https://learn.microsoft.com/azure/app-service/overview-vnet-integration), [banco por região](https://learn.microsoft.com/azure/postgresql/overview#azure-regions), [renovação do crédito](https://learn.microsoft.com/industry/nonprofit/microsoft-for-nonprofits/renew-azure-grant) e [calculadora de preços](https://azure.microsoft.com/pricing/calculator/).
