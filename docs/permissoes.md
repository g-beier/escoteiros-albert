# Permissões por escopo: proposta

Situação: aprovada em 2026-12-27, todas as etapas feitas em 2026-12-28. Não há mais níveis por módulo: cada pessoa tem a própria lista. A coluna "Hoje" e as seções de análise e conversão descrevem o que havia antes.

O catálogo que vale é o de `apps/gestao/lib/permissions.ts`, igual ao da tabela `permissions`.

Já decidido (2026-12-27):

- Os modelos só preenchem as caixas. Cada pessoa tem a própria lista.
- Dar acesso é uma permissão única, `usuarios:gerenciar`.
- O escotista pode ver as fichas só da própria seção (`associados:ver-minha-secao`).
- Quem só consulta o Financeiro não vê nomes de associados em Mensalidades.
- Importar e exportar dados exigem permissão própria, inclusive as planilhas do Financeiro.
- A Comissão Fiscal só consulta.

## O que a análise das telas mostrou

Foram percorridas as telas, as ações e as funções do banco. O problema é maior que "Editor pode demais": os quatro níveis misturam **ver**, **ver dados de pessoas**, **fazer**, **revisar** e **configurar**.

### Dados que aparecem para quem não deveria

| Onde                                | O que acontece hoje                                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Devedores                           | Esconde os nomes de quem tem Consulta e mostra "Devedor 3"                                                                                  |
| Resumo do Financeiro e Mensalidades | Mostram **com nome** quem está com a mensalidade atrasada, para a mesma Consulta                                                            |
| Lançamento que gerou uma dívida     | O banco entrega o associado da dívida à Consulta                                                                                            |
| Exportar                            | A tela só abre para quem importa, mas o endereço entrega à Consulta o ZIP com tudo o que ela lê: pessoas, familiares e dívidas **com nome** |
| Lançamento conciliado               | Mostra à Consulta o CPF ou CNPJ de quem pagou, vindo do extrato                                                                             |
| Cadastro, no banco                  | Quem lê o Financeiro lê a tabela inteira de associados: nascimento, apelido e observações                                                   |

O nome escondido em Devedores, portanto, não protege: a mesma pessoa o encontra em outras telas.

### Fluxos que param no meio

| Fluxo                                     | Onde para                                                                                                                                                   |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Controle de dados**                     | A tela e a Ajuda deixam o Colaborador marcar, mas o banco recusa: `control_status_set` exige Editor. Limpar a marca funciona. É um bug, confirmado em teste |
| **Inscrição de jovem**                    | O Colaborador começa, mas os itens de controle pedem Editor e o pagamento pede o Financeiro                                                                 |
| **Desligamento**                          | O Colaborador desliga, mas só o Editor marca os acessos removidos                                                                                           |
| **Reservar espaço ou responder presença** | Não exigem módulo nenhum, mas quem fica sem módulo sai do grupo. O chefe precisa ganhar Consulta em algo só para continuar entrando                         |
| **Chefe de seção**                        | O Início mostra avisos dos jovens da seção dele. Para abrir a ficha de um, precisa ler o cadastro do grupo inteiro                                          |
| **Curso ou evento na frequência**         | Lançar a data é do Associados; criar ou mudar o evento é das Ações                                                                                          |

### Tarefas de pessoas diferentes no mesmo nível

- **Editor do Financeiro:** conciliar, emitir recibos, mudar rubricas, isentar mensalidade e mudar o acordo de uma dívida.
- **Editor do Associados:** revisar cadastro, lançar frequência, cuidar da formação, corrigir a vida escoteira, mudar seções e excluir pessoas.
- **Editor das Ações:** mudar o plano do ano e confirmar reservas de espaço.

## O modelo

- Uma **permissão** é um texto `escopo:ação`. A pessoa tem ou não tem; não há níveis.
- O **escopo** é um assunto, não um módulo do menu.
- As ações seguem cinco perguntas, sempre nesta ordem: **ver**, **ver dados de pessoas**, **fazer**, **revisar** e **configurar**.
- **Dependência.** Fazer exige ver. A tela marca a permissão exigida e diz qual foi; o banco recusa a lista incompleta.
- **Revisão.** Quem faz sem poder revisar grava "para revisar", como o Colaborador hoje.
- **O banco decide.** O que a pessoa não pode ver não sai do banco; a tela não recebe o dado para esconder depois.

### Sem permissão nenhuma

Quem tem acesso ao Gestão, mesmo com a lista vazia, pode:

- ver a Ajuda e responder à própria previsão de presença;
- ver as reservas e reservar para as seções em que atua, ou para a Diretoria se for dirigente;
- ver no Início os avisos dos jovens das próprias seções.

Ficar sem permissões deixa de tirar a pessoa do grupo. Remover o acesso passa a ser só pelo botão **Remover**.

## Catálogo

**P** marca o que mostra dados de pessoas. "Hoje" é o menor nível que permite a ação.

### Financeiro

| Permissão                          | Permite                                                     | Exige                            | Hoje          |
| ---------------------------------- | ----------------------------------------------------------- | -------------------------------- | ------------- |
| `financeiro:ver-resumo`            | Saldos, totais por rubrica e realizado, sem pessoas         |                                  | Consulta      |
| `financeiro:ver-lancamentos` **P** | Lançamentos, anexos e movimentações                         | `ver-resumo`                     | Consulta      |
| `financeiro:lancar`                | Criar, mudar e excluir lançamentos não revisados            | `ver-lancamentos`                | Colaborador   |
| `financeiro:revisar-lancamentos`   | Revisar, excluir revisados e arquivar documentos            | `lancar`                         | Editor        |
| `financeiro:editar-em-lote`        | Mudar vários de uma vez, juntar e separar                   | `revisar-lancamentos`            | Administrador |
| `financeiro:configurar`            | Contas, rubricas e formas de pagamento                      | `ver-resumo`                     | Editor        |
| `extrato:conciliar` **P**          | Importar OFX, vincular, ignorar e criar a partir do extrato | `financeiro:lancar`              | Editor        |
| `recibos:ver` **P**                | Recibos emitidos, com o CPF de quem doou                    | `ver-resumo`                     | Consulta      |
| `recibos:emitir` **P**             | Emitir, cancelar, dispensar e agrupar notas                 | `recibos:ver`, `ver-lancamentos` | Editor        |
| `recibos:configurar`               | Assinatura dos recibos                                      | `recibos:ver`                    | Administrador |

O CPF do extrato, na página do lançamento, aparece só para quem concilia ou emite recibos.

### Mensalidades e dívidas

| Permissão                   | Permite                                                                             | Exige                                   | Hoje     |
| --------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------- | -------- |
| `mensalidades:ver` **P**    | Grade do ano, com "Associado 3" no lugar do nome                                    |                                         | Consulta |
| `mensalidades:editar` **P** | Situação do mês, isenção e valor individual                                         | `mensalidades:ver`, `dividas:ver-nomes` | Editor   |
| `mensalidades:configurar`   | Valor do ano, vencimento e valores do registro                                      |                                         | Editor   |
| `dividas:ver`               | Valores, rubricas e acordos, com "Devedor 3" no lugar do nome                       |                                         | Consulta |
| `dividas:ver-nomes` **P**   | Quem deve e de quem é cada mensalidade, em todas as telas, relatórios e exportações | `dividas:ver`                           | Editor   |
| `dividas:editar` **P**      | Corrigir, excluir e registrar acordo                                                | `dividas:ver-nomes`                     | Editor   |

- Sem `mensalidades:ver` e `dividas:ver-nomes`, o Resumo mostra só a quantidade de atrasados.
- Sem `dividas:ver-nomes`, a grade de Mensalidades mostra situação, seção e valores, sem nome, busca, equipe nem datas de entrada e saída; a ficha não traz o cartão de mensalidades.
- Limite: quem também vê os lançamentos lê neles quem pagou, e pode comparar datas e valores com a grade.
- Quem lança um pagamento escolhe a dívida de uma pessoa. Por isso, dívidas no formulário de lançamento pedem `dividas:ver-nomes`; sem ela, o lançamento é feito sem ligar à dívida.
- **Limite:** o nome digitado no título ou na descrição de um lançamento aparece para quem tem `financeiro:ver-lancamentos`. Quem não pode ver pessoas deve ter só `ver-resumo`.

### Associados

| Permissão                          | Permite                                                         | Exige                  | Hoje                  |
| ---------------------------------- | --------------------------------------------------------------- | ---------------------- | --------------------- |
| `associados:ver-lista` **P**       | Nome, ramo, seção, equipe e função                              |                        | Consulta              |
| `associados:ver-fichas` **P**      | Nascimento, familiares, observações, passagens e vida escoteira | `ver-lista`            | Consulta              |
| `associados:ver-minha-secao` **P** | Lista e fichas dos jovens das seções em que a pessoa atua       |                        | não existe            |
| `associados:editar-cadastro`       | Cadastrar e mudar dados, familiares e funções                   | `ver-fichas`           | Colaborador           |
| `associados:movimentar`            | Passagem, desligamento e reingresso                             | `ver-fichas`           | Colaborador           |
| `associados:inscrever`             | Assistente de inscrição e efetivação                            | `editar-cadastro`      | Colaborador           |
| `associados:revisar-cadastro`      | Revisar e editar em lote                                        | `editar-cadastro`      | Editor                |
| `associados:editar-vida-escoteira` | Linha do tempo e estrelas                                       | `ver-fichas`           | Editor                |
| `associados:excluir`               | Excluir e restaurar cadastros                                   | `revisar-cadastro`     | Editor                |
| `associados:configurar`            | Seções e equipes                                                | `ver-lista`            | Editor                |
| `controle:ver` **P**               | Controle de dados                                               | `associados:ver-lista` | Consulta              |
| `controle:editar` **P**            | Marcar itens e acessos removidos                                | `controle:ver`         | Colaborador ou Editor |
| `controle:configurar`              | Itens, validades e instruções                                   | `controle:ver`         | Editor                |

### Frequência, formação e presença

| Permissão                       | Permite                               | Exige                  | Hoje          |
| ------------------------------- | ------------------------------------- | ---------------------- | ------------- |
| `frequencia:ver` **P**          | Grades de jovens e adultos            | `associados:ver-lista` | Consulta      |
| `frequencia:lancar`             | Chamada, faltas conferidas e datas    | `frequencia:ver`       | Editor        |
| `frequencia:configurar`         | Períodos e regras                     | `frequencia:ver`       | Editor        |
| `formacao:ver` **P**            | Níveis, cursos e previsão dos adultos |                        | Consulta      |
| `formacao:editar`               | Necessidades, inscrições e preços     | `formacao:ver`         | Editor        |
| `presenca:responder-por-outros` | Responder à previsão por outra pessoa |                        | Administrador |

### Ações e espaços

| Permissão                       | Permite                                                                   | Exige                 | Hoje           |
| ------------------------------- | ------------------------------------------------------------------------- | --------------------- | -------------- |
| `acoes:ver`                     | Calendário, acompanhamento e relatórios; comentar                         |                       | Consulta       |
| `acoes:marcar-minhas`           | Marcar as ações pelas quais responde                                      | `acoes:ver`           | Colaborador    |
| `acoes:marcar-todas`            | Marcar as de qualquer responsável e o resultado de eventos                | `acoes:marcar-minhas` | Editor         |
| `acoes:criar`                   | Ano em rascunho: criar ações e eventos e mudar os seus                    | `acoes:ver`           | Colaborador    |
| `acoes:editar-acoes`            | Mudar e excluir qualquer ação; ano aprovado: criar e cancelar             | `acoes:criar`         | Editor         |
| `acoes:editar-eventos`          | Mudar e excluir qualquer evento; ano aprovado: criar, duplicar e cancelar | `acoes:criar`         | Editor         |
| `acoes:revisar-acoes`           | Revisar ações, eventos e marcas; aprovar e encerrar o ano                 | `acoes:ver`           | Editor         |
| `acoes:planejar`                | Plano de Grupo, plano do ano, supersábados, local e seção de serviço      | `acoes:ver`           | Editor         |
| `acoes:corrigir-plano-de-grupo` | Plano de Grupo já aprovado: indicadores, diagnóstico e metas              | `acoes:planejar`      | Editor         |
| `acoes:configurar`              | Áreas, órgãos, cores e ordem                                              | `acoes:ver`           | Editor         |
| `espacos:reservar-para-todos`   | Reservar e mudar por qualquer seção, inclusive no passado                 |                       | Editor (Ações) |
| `espacos:confirmar-reservas`    | Confirmar os pedidos à Comunidade                                         |                       | Editor (Ações) |
| `espacos:configurar`            | Espaços e formulários                                                     |                       | Editor (Ações) |

### Inventário

| Permissão                          | Permite                                         | Exige                   | Hoje        |
| ---------------------------------- | ----------------------------------------------- | ----------------------- | ----------- |
| `inventario:ver`                   | Materiais, movimentações e folha de conferência |                         | Consulta    |
| `inventario:movimentar`            | Entradas, retiradas, transferências e baixas    | `inventario:ver`        | Colaborador |
| `inventario:editar-materiais`      | Cadastrar e mudar materiais                     | `inventario:movimentar` | Colaborador |
| `inventario:revisar-movimentacoes` | Revisar movimentações                           | `inventario:ver`        | Editor      |
| `inventario:configurar`            | Divisões, famílias, variações, ordem e junção   | `inventario:ver`        | Editor      |
| `lojinha:definir-precos`           | Pôr à venda e mudar o preço                     | `inventario:ver`        | Editor      |

Vender na Lojinha continua sendo `financeiro:lancar`: a venda é um lançamento que baixa o estoque.

### Gestão

| Permissão                  | Permite                                                            | Exige            | Hoje                       |
| -------------------------- | ------------------------------------------------------------------ | ---------------- | -------------------------- |
| `usuarios:gerenciar` **P** | Dar e tirar permissões e ligar o acesso ao associado               |                  | Administrador              |
| `historico:ver` **P**      | Histórico dos módulos que a pessoa vê, evento a evento             |                  | Editor                     |
| `dados:exportar` **P**     | Baixar planilhas do que a pessoa já vê, inclusive as do Financeiro |                  | Consulta                   |
| `dados:importar`           | Importar planilhas nos escopos que a pessoa configura              | `dados:exportar` | Editor ou Administrador    |
| `site:publicar-contas`     | Contas do ano no site                                              |                  | Administrador (Financeiro) |
| `site:publicar-contagem`   | Contagem de associados no site                                     |                  | Administrador (Associados) |

Exportar é separado de ver porque um arquivo com dados de menores sai do Gestão e não volta.

## Fluxos que cruzam escopos

| Fluxo                           | Permissões                                                       | Quando falta uma                                                      |
| ------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| Inscrever um jovem              | `associados:inscrever` + `controle:editar` + `financeiro:lancar` | O passo aparece com o nome de quem pode fazê-lo, e a inscrição espera |
| Desligar                        | `associados:movimentar` + `controle:editar`                      | O desligamento conclui; os acessos a remover viram pendência          |
| Conferir pendências ao desligar | `mensalidades:ver` + `dividas:ver-nomes`                         | Mostra a quem perguntar, sem dizer se há dívida                       |
| Data de evento na frequência    | `frequencia:lancar` + `acoes:criar` ou `acoes:editar-eventos`    | A data avulsa continua possível                                       |
| Curso na previsão de formação   | `formacao:editar` + `acoes:criar`                                | O curso entra sem evento                                              |
| Venda da Lojinha                | `financeiro:lancar`                                              | Não aparece                                                           |

Hoje o app já diz os nomes dos Editores a quem pedir. A regra passa a ser "quem tem a permissão que falta".

## Telas

- **Menu.** O módulo aparece se a pessoa vê algo nele, e abre na primeira tela permitida. Quem só tem `mensalidades:ver` entra no Financeiro direto em Mensalidades.
- **Configurações.** Aparece quando há ao menos uma aba permitida, e só com essas abas. Hoje Associados e Ações a mostram também à Consulta.
- **Não pode ver:** o item some. **Vê, mas não faz:** a tela abre sem os botões. **Falta um passo de um fluxo:** aparece, com o nome de quem faz.
- **Textos.** "Seu acesso é de Consulta" vira "Você pode ver, mas não alterar".
- **Início, busca, Registro rápido e fila sem internet** seguem as mesmas permissões. O que estava na fila e perdeu a permissão é recusado com explicação, como hoje.

### Tela de Usuários

A tabela atual, com uma coluna por módulo, não comporta esse modelo.

1. **Lista.** Pessoa, situação, o nome do modelo quando a lista é igual à dele, um resumo por assunto ("tudo", "só vê" ou "3 de 6") e o aviso de quem vê dados de pessoas.
2. **Página da pessoa.** Um cartão por assunto. No alto, **Preencher com um modelo**, que troca a lista e mostra o que a pessoa vai ganhar e perder antes de salvar.
3. **Quem pode.** A pergunta inversa: escolhe-se a permissão (`?pode=`) e aparece quem a tem.
4. **Modelos.** Criar, mudar e excluir.

## Modelos

Com estes um grupo começa. Depois são dele: em `/usuarios/modelos`, quem tem `usuarios:gerenciar` cria, muda e exclui. O modelo só preenche a lista de uma pessoa, ao cadastrar ou em `/usuarios/<id>`; mudar ou excluir um modelo não muda ninguém.

| Modelo                       | Preenche                                                                                                                |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Tesouraria**               | Todo o Financeiro, extrato, recibos, mensalidades e dívidas; `associados:ver-lista`, `acoes:ver`, `acoes:marcar-minhas` |
| **Apoio à tesouraria**       | `financeiro:lancar`, `mensalidades:ver`                                                                                 |
| **Comissão Fiscal**          | `financeiro:ver-lancamentos`, `recibos:ver`, `mensalidades:ver`, `dividas:ver`, `historico:ver`                         |
| **Secretaria (DA)**          | Associados e controle completos, menos excluir; `dados:exportar`, `espacos:confirmar-reservas`, Ações como colaborador  |
| **Métodos Educativos (DME)** | Fichas, vida escoteira, frequência e formação completas; Ações completas                                                |
| **Chefe de seção**           | `associados:ver-minha-secao`, `acoes:ver`, `acoes:marcar-minhas`, `acoes:criar`, `inventario:ver`                       |
| **Almoxarifado**             | Inventário completo, `lojinha:definir-precos`                                                                           |
| **Presidência**              | Ver tudo, revisar e planejar Ações, `historico:ver`                                                                     |
| **Tudo**                     | Todas as permissões                                                                                                     |

## Conversão dos níveis atuais

Cada nível vira a lista da coluna "Hoje", com quatro mudanças de propósito:

1. Consulta do Financeiro deixa de ver nomes em Mensalidades: não recebe `mensalidades:ver`.
2. Ninguém recebe `dados:exportar` só por ter Consulta; recebem os Editores e Administradores.
3. A leitura do cadastro pelo Financeiro cai para nome, ramo, seção e situação.
4. Só quem administra os quatro módulos recebe `usuarios:gerenciar`. Se ninguém administrar, a conversão para e avisa.

O Colaborador do Associados recebe `controle:editar`, o que resolve o bug do Controle de dados.

## Proteções

- Ninguém tira de si `usuarios:gerenciar`, e o grupo nunca fica sem alguém que a tenha.
- Toda mudança entra no Histórico: quem mudou, de quem, o que ganhou e o que perdeu.
- O banco recusa permissão desconhecida. Um teste compara a lista do código com a do banco.
- Para cada permissão, um teste com ela e outro sem ela, no banco. Para cada item **P**, um teste confere que o dado não sai para quem não a tem.

## Fora desta mudança

- **Chefe lançar a frequência da seção.** Já foi decidido que só a DME lança.
- **Controle de dados por diretoria.** O Início já filtra os avisos por diretoria. Travar a edição só se fizer falta.
- **Permissão só para vender na Lojinha.** Exigiria um lançamento limitado à venda. Fica para quando houver um vendedor que não possa lançar o resto.
- **Prazo de validade** de uma permissão.

## Etapas

Cada etapa deixa o app funcionando.

1. **Base (feita).** Catálogo, lista por pessoa, `has_permission` e conversão automática a partir dos níveis. Já valem por permissão: importar, exportar e marcar o Controle de dados. A leitura da própria seção está pronta no banco, ainda sem tela.
2. **Tela de Usuários (feita).** `/usuarios/<id>`, para quem tem `usuarios:gerenciar`, ajusta exportar, importar, Controle de dados e ajustar permissões. Mudar o nível preserva o ajuste. Modelos, resumo na lista e "Quem pode…" entram quando houver mais escopos separados. Com a checagem das permissões exigidas. Só com os escopos já separados; os demais continuam em níveis, e cada etapa seguinte troca mais um.
3. **Ações, espaços e presença (feita).** Telas, banco, Registro rápido e Início obedecem só às permissões; o nível nas Ações apenas preenche a lista. Configurações das Ações mostra só as abas permitidas. Importar a planilha das Ações pede todas as permissões que ela usa. As tabelas de espaços e reservas são lidas por quem vê as Ações ou cuida dos espaços; os demais usam `/espacos`.
4. **Financeiro, mensalidades, dívidas e recibos (feita).** Menu, abas e telas mostram só o permitido; quem tem só `mensalidades:ver` entra direto em Mensalidades. O Financeiro deixou de ler o cadastro inteiro dos associados: vê nome, ramo, seção e situação. O CPF do extrato fica com quem concilia ou emite recibos.
   - Lançamento ligado a dívida só é criado, mudado ou excluído por quem tem `dividas:ver-nomes`; os demais abrem para ver.
   - Pendências no desligamento pedem `mensalidades:ver` e `dividas:ver-nomes`; sem elas, a tela diz a quem perguntar.
   - Importar as planilhas do Financeiro pede `editar-em-lote`, `configurar`, `mensalidades:editar`, `mensalidades:configurar` e `dividas:editar`; baixar os CSV pede ver lançamentos, mensalidades e quem deve.
5. **Associados, controle, frequência e formação (feita).** Menu, abas, relatórios e telas mostram só o permitido.
   - Quem só vê a lista recebe nome, ramo, seção, equipe, função, apelido, registro (com o prazo do provisório) e situação; o banco deixa nascimento, promessa, observações e revisão em branco. A ficha abre reduzida.
   - `associados:ver-minha-secao` abre o módulo como "Minha seção", só com os jovens dela e só para leitura.
   - A formação traz o nome dos adultos, sem a lista. O controle traz os responsáveis dos jovens. A frequência traz entrada e saída.
   - Desligar vários pede `movimentar` e `revisar-cadastro`; marcar acesso removido pede `controle:editar`, não mais Editor. Padronizar uma coluna pede `controle:configurar`. Corrigir a data de entrada pede `revisar-cadastro`.
   - Importar pede revisar, movimentar, configurar, vida escoteira, e mudar e configurar controle e frequência; baixar os CSV pede ver fichas, controle e frequência.
6. **Inventário, histórico, exportação, importação e site (feita).** Todas as permissões do catálogo já se ajustam em `/usuarios/<id>`.
   - Movimentar, mudar o cadastro, revisar, configurar e definir preços da Lojinha são independentes nas telas, na edição em massa e no banco. Quem só define preços põe à venda sem movimentar nem mudar a ordem das variações.
   - Corrigir ou recusar uma movimentação pede revisar e movimentar. Converter em peças pede `editar-materiais`; juntar materiais pede `configurar`.
   - Configurações do Inventário deixou de abrir para quem só vê: divisões e famílias pedem `configurar`.
   - Histórico: `historico:ver` abre o dos módulos que a pessoa vê, sem pedir revisar ou configurar. O banco decide evento a evento:

     | Evento                           | Sai para quem vê                            | O que falta quando não vê o resto                                                     |
     | -------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------- |
     | Dívidas e acordos                | `dividas:ver`                               | Sem `dividas:ver-nomes`: "Nome oculto", sem motivo nem link                           |
     | Mensalidades                     | `mensalidades:ver`                          | Sem `dividas:ver-nomes`: "Nome oculto", sem observação                                |
     | Lançamentos, extrato e cadastros | `financeiro:ver-lancamentos`                | Sem `recibos:ver`: sem o nome do recibo; CPF coberto para quem não concilia nem emite |
     | Controle, frequência e formação  | a permissão de ver cada um                  | Não sai                                                                               |
     | Fichas, familiares e inscrições  | `associados:ver-fichas`, ou a própria seção | Sem `dividas:ver-nomes`: inscrição sem valores pagos nem devidos                      |
     | Inventário e Ações               | ver o módulo                                |                                                                                       |
     | Mudanças de acesso               | `usuarios:gerenciar`                        | Não sai                                                                               |

     Texto livre, como o nome de um lançamento, sai como está nas telas. O histórico na página do lançamento segue a mesma regra dos recibos.

   - Importar o Inventário pede `editar-materiais`, `revisar-movimentacoes`, `configurar` e `definir-precos`: a planilha troca tudo, já revisado e com preços. Baixar pede `inventario:ver`.
   - As contas e a contagem no site já obedeciam a `site:*` desde as etapas 4 e 5.
7. **Modelos e limpeza (feita).** Saíram os níveis, as colunas `*_role`, o tipo `module_role` e o administrador por módulo: cadastrar, remover, ligar ao associado e ajustar pedem `usuarios:gerenciar`. Entraram os modelos editáveis, o resumo na lista e **Quem pode**. O arquivo de mudança para se algum grupo ficar sem ninguém com `usuarios:gerenciar`.

Tamanho medido: 513 funções SQL, 251 com teste de nível; 96 regras de leitura; 154 arquivos TypeScript e 33 de conteúdo.
