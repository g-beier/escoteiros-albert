# Gestão do Grupo Escoteiro Albert Schweitzer: hospedagem, uso e custo previsto

Estimativa de 16/12/2026, **versão 6**, para os voluntários do grupo.

> **O que mudou na versão 6:** os serviços foram criados em 14/12/2026 e o custo agora é **medido**. No teste com dados fictícios, os relatórios em PDF travavam o servidor pequeno; ele passou para o tamanho **B3** (4 processadores, 7 GB). Em compensação, a assinatura tem a **franquia gratuita de 12 meses** da Microsoft, que paga o banco de dados até **16/11/2027**. Resultado: cerca de **US$ 60 por mês** até lá e cerca de **US$ 93 por mês** depois.
>
> Versão 5 (14/12/2026): o sistema passa a rodar num servidor pequeno **sempre ligado** (App Service), em vez de um serviço que desliga quando ninguém usa (Container Apps). O custo cai de cerca de **US$ 64 para cerca de US$ 48 por mês**, o primeiro acesso deixa de demorar alguns segundos e o uso deixa de mexer na conta. A contrapartida: cada atualização do sistema o deixa fora do ar por cerca de 1 minuto, e por isso as atualizações serão feitas à noite. O crédito da Microsoft já está ativo e o banco pequeno está liberado em São Paulo.
>
> Versão 4 (02/12/2026): entraram o módulo Ações, o Registro rápido pelo celular, os recibos de doação e a exclusão automática de associados após a quarentena.

## Em resumo

- **O que é:** o Gestão é o sistema interno do grupo, com Financeiro, Inventário, Associados e Ações. Os serviços já estão criados e em **teste com dados fictícios**; os dados reais entram em 2027.
- **Onde ficaria:** na nuvem da Microsoft (Azure), com os dados em São Paulo.
- **Quando começa:** todos os dados começam em **2027**. Não serão importados anos anteriores.
- **Quanto custa:** cerca de **US$ 60 por mês** até 16/11/2027 (o banco está na franquia gratuita) e cerca de **US$ 93 por mês** depois, sempre o mesmo valor, use-se muito ou pouco.
- **Quem paga:** o crédito de **US$ 2.000 por ano** que a Microsoft dá a organizações sem fins lucrativos, já ativo para o grupo até novembro de 2027. Do início (14/12/2026) até o fim deste crédito, o sistema usa cerca de **US$ 665, 33%** dele. Num crédito renovado, sem a franquia, seriam cerca de **US$ 1.115 por ano, 56%**. Se o crédito não for renovado, o valor sai do cartão cadastrado.
- **O que falta:** terminar o teste com dados fictícios e cadastrar os dados de 2027.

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
| App Service | Executa o sistema, sempre ligado | 4 processadores, 7 GB de memória (B3) | 59,13 |
| Azure Database for PostgreSQL | Banco de dados | 1 processador, 2 GB de memória (B1ms) | 25,55 (0 até 16/11/2027) |
| Disco do banco | Espaço para os dados | 32 GB, o menor disponível | 6,99 (0 até 16/11/2027) |
| DNS privado | Permite ao sistema achar o banco na rede privada | 1 | 0,50 |
| Alertas | Avisam por e-mail se o sistema cair, der erros ou a exclusão automática falhar | 3 alertas | cerca de 0,70 |
| Log Analytics | Registro de erros e funcionamento | Teto de 0,15 GB por dia, dentro da franquia de 5 GB | 0 dentro da franquia |
| Key Vault | Cofre das senhas do sistema | Padrão | centavos |
| Blob Storage | Comprovantes, recurso hoje desligado | Cerca de 1 GB por ano, se ligado | centavos |
| **Total** | | | **cerca de 60,33 até 16/11/2027; 92,87 depois** |

**Franquia gratuita:** toda assinatura nova do Azure ganha 12 meses de alguns serviços sem custo; a do grupo vai de 16/11/2026 a 16/11/2027 e cobre **um** banco B1ms com até 32 GB de disco e 32 GB de cópias de segurança. A conta de 15/12/2026 confirmou o banco a R$ 0. Trocar o banco de tamanho, criar um segundo ou passar de 32 GB faz ele voltar a ser cobrado.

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

O servidor fica ligado o tempo todo por um preço fixo, então o número de acessos e de horas de uso não altera o custo. O limite passa a ser a capacidade do servidor: 20 acessos ao mesmo tempo foram testados sem falhas num servidor menor que este. O B3 é o maior tamanho da linha básica; os relatórios em PDF rodam separados do resto, para não travar quem está usando o sistema.

A exclusão diária de associados em quarentena roda dentro do próprio banco, de madrugada, sem custo.

## Como será 2027

| Período | O que muda | Custo no mês |
|---|---|--:|
| Janeiro | Saldos iniciais, cadastros por planilha (CSV) e plano de ações | 60,33 |
| Fevereiro a meados de novembro | Uso normal (mensalidades de março a dezembro) | 60,33 |
| Meados de novembro a dezembro | Acaba a franquia gratuita; o banco passa a ser cobrado | 92,87 |
| **Ano de 2027** | | **cerca de 775** |

**Inventário e associados:** a planilha do inventário (Doc 31) e as dos associados (Docs 10, 13, 14 e 22) agora entram pela tela Importar, em CSV, sem digitar as 1.300 linhas (eram cerca de 43 horas de trabalho voluntário em janeiro). Digitar à mão não muda o custo.

Os serviços estão criados desde 14/12/2026: dezembro de 2026 custa cerca de US$ 34, já contado nos US$ 665 do crédito atual.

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
| 20 pessoas, 2 vezes por semana (previsto), com a franquia | 60,33 | 725 | 36% |
| 20 pessoas, todos os dias, com a franquia | 60,33 | 725 | 36% |
| Sistema ocupado o tempo todo (por exemplo, robôs da internet acessando) | 60,33 | 725 | 36% |
| Qualquer uso, depois da franquia (a partir de 16/11/2027) | 92,87 | 1.115 | 56% |
| Teto aceito pelo grupo | 150 | 1.800 | 90% |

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
- Há avisos de orçamento por e-mail quando o mês passa de R$ 75, 100, 125, 140, 400, 600 e 800 (em reais, a moeda da cobrança; os quatro primeiros saem todo mês, com o gasto normal) e haverá um lembrete 30 dias antes do vencimento (16/11/2027). O aviso não interrompe a cobrança.
- A franquia gratuita vence no mesmo dia do crédito e **não se renova**: a partir daí o banco custa cerca de US$ 33 por mês.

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

- **Preços:** tabela pública do Azure para a região Brazil South, consultada em 14/12/2026, com mês de 730 horas, conferida com a conta real de 15/12/2026 (B3 a R$ 0,4755 por hora, banco a R$ 0). Não incluem impostos, IOF, câmbio nem reajustes. Para converter em reais, multiplique pela cotação do dia.
- **Medição:** o sistema foi executado num computador de desenvolvimento, com cinco anos de dados fictícios. Foram medidas 13 telas, as listas roladas até o fim, 20 acessos simultâneos (sem falhas) e 3 relatórios (requisições, memória e crescimento do banco).
- **Contas:** Financeiro = 4 telas por lançamento, 1,5 por linha de extrato, 1 por mensalidade e 800 consultas. Inventário = 4 por movimentação e 1.000 consultas. Associados = 3 por alteração e 1.100 consultas. Início = 2 por acesso. Ações = 5 por acesso. Registro rápido = 2 por registro. Janeiro soma o lançamento dos saldos, a conferência das planilhas importadas e o cadastro do plano de ações.
- **Limites:** gravações foram estimadas, não medidas. A velocidade no Azure não foi medida (será no teste com dados fictícios). Registros de erro foram estimados dentro da franquia.
- **Referências da Microsoft:** [preços do App Service](https://azure.microsoft.com/pricing/details/app-service/linux/), [rede privada do App Service](https://learn.microsoft.com/azure/app-service/overview-vnet-integration), [banco por região](https://learn.microsoft.com/azure/postgresql/overview#azure-regions), [renovação do crédito](https://learn.microsoft.com/industry/nonprofit/microsoft-for-nonprofits/renew-azure-grant) e [calculadora de preços](https://azure.microsoft.com/pricing/calculator/).
