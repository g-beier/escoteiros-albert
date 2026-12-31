---
title: O que cada permissão permite
summary: Todas as permissões do Gestão, o que cada uma abre em cada módulo, do que ela depende e o que muda sem ela.
module: geral
order: 6
---

Cada pessoa tem a própria lista de permissões. Esta página explica cada uma. Para mudar a lista de alguém, siga [como dar, mudar ou tirar o acesso](dar-acesso-a-uma-pessoa.md).

## Como as permissões funcionam

- **Ver vem antes de fazer.** Muitas permissões precisam de outra, indicada na coluna **Precisa de**.
- **O que a pessoa não vê não aparece.** O módulo, a aba ou o botão some, em vez de abrir com um aviso de bloqueio.
- **Quem faz sem poder revisar deixa para revisar.** O registro vale na hora e outra pessoa confere depois.
- **Dados de pessoas.** O sinal **(P)** marca as permissões que mostram nomes, documentos ou fichas, inclusive de jovens. Dê só a quem precisa.

### Sem nenhuma permissão

Quem tem acesso ao Gestão, mesmo com a lista vazia, pode:

- ler a Ajuda;
- [responder à própria previsão de presença](responder-previsao-de-presenca.md);
- ver as reservas e [reservar um espaço](reservar-um-espaco.md) para as seções em que atua;
- ver no Início os avisos dos jovens das próprias seções.

As seções vêm da função no cadastro. Por isso, o acesso precisa estar [ligado ao cadastro da pessoa](dar-acesso-a-uma-pessoa.md#ligar-o-acesso-ao-cadastro-da-pessoa).

## Financeiro

| Permissão                   | O que permite                                                          | Precisa de                    |
| --------------------------- | ---------------------------------------------------------------------- | ----------------------------- |
| **Ver o resumo**            | Ver saldos, totais por rubrica e o realizado, sem dados de pessoas.    |                               |
| **Ver lançamentos** (P)     | Abrir os lançamentos, com anexos e o associado de cada um.             | Ver o resumo                  |
| **Lançar**                  | Criar lançamentos e mudar ou excluir os que ainda não foram revisados. | Ver lançamentos               |
| **Revisar lançamentos**     | Marcar como revisado, excluir revisados e arquivar documentos.         | Lançar                        |
| **Editar em lote**          | Mudar vários lançamentos de uma vez, juntar e separar.                 | Revisar lançamentos           |
| **Configurar**              | Manter contas, rubricas e formas de pagamento.                         | Ver o resumo                  |
| **Conciliar o extrato** (P) | Importar o extrato, vincular, ignorar linhas e lançar a partir dele.   | Lançar                        |
| **Ver recibos** (P)         | Ver os recibos emitidos, com o CPF de quem doou.                       | Ver o resumo                  |
| **Emitir recibos** (P)      | Emitir, cancelar e dispensar recibos e agrupar notas.                  | Ver recibos e Ver lançamentos |
| **Configurar recibos**      | Trocar a assinatura que sai neles.                                     | Ver recibos                   |

O que muda na prática:

- **O texto do lançamento não é filtrado.** Um nome escrito no título ou na descrição aparece para todos que têm **Ver lançamentos**. Para quem não pode ver pessoas, dê só **Ver o resumo**.
- **O CPF que vem do extrato** aparece só para quem concilia ou emite recibos.
- **Vender na Lojinha é lançar.** A venda baixa o estoque sozinha, e quem vende não precisa de permissão no Inventário.
- **Pagamento de dívida pede Ver quem deve.** Sem ela, a pessoa lança o valor, mas não o liga a uma dívida, e abre só para ver os lançamentos que já têm uma.

## Mensalidades e dívidas

| Permissão                  | O que permite                                                   | Precisa de                       |
| -------------------------- | --------------------------------------------------------------- | -------------------------------- |
| **Ver mensalidades** (P)   | Ver a situação de cada mês na grade do ano.                     |                                  |
| **Mudar mensalidades** (P) | Marcar a situação do mês, isentar e combinar valor individual.  | Ver mensalidades e Ver quem deve |
| **Configurar valores**     | Definir o valor do ano, o vencimento e os valores do registro.  |                                  |
| **Ver dívidas sem nome**   | Ver valores, rubricas e acordos em Devedores.                   |                                  |
| **Ver quem deve** (P)      | Ver o nome da pessoa em cada dívida e na grade de mensalidades. | Ver dívidas sem nome             |
| **Mudar dívidas** (P)      | Corrigir, excluir e registrar o acordo de pagamento.            | Ver quem deve                    |

**Ver quem deve** é a permissão que mostra os nomes. Sem ela:

- Devedores mostra "Devedor 3", e a grade mostra "Associado 3", com a situação e os valores;
- o Resumo mostra quantos estão atrasados, sem dizer quem;
- a ficha do associado não traz as mensalidades;
- o histórico mostra "Nome oculto" nas dívidas e nas mensalidades.

**Atenção:** quem também tem **Ver lançamentos** vê neles quem pagou. Comparando datas e valores, pode deduzir de quem são algumas linhas da grade.

## Associados

| Permissão                      | O que permite                                                                            | Precisa de        |
| ------------------------------ | ---------------------------------------------------------------------------------------- | ----------------- |
| **Ver a lista** (P)            | Ver nome, ramo, seção, equipe, função e situação de todos.                               |                   |
| **Ver as fichas** (P)          | Abrir a ficha completa: nascimento, familiares, observações, passagens e vida escoteira. | Ver a lista       |
| **Ver só a própria seção** (P) | Ver a lista e as fichas dos jovens das seções em que a pessoa é escotista.               |                   |
| **Cadastrar e mudar**          | Cadastrar pessoas e mudar dados, familiares e funções.                                   | Ver as fichas     |
| **Movimentar**                 | Registrar passagem, desligamento e reingresso.                                           | Ver as fichas     |
| **Inscrever**                  | Usar o assistente de inscrição e efetivação.                                             | Cadastrar e mudar |
| **Revisar cadastros**          | Conferir o que outros gravaram e mudar vários de uma vez.                                | Cadastrar e mudar |
| **Mudar a vida escoteira**     | Corrigir a linha do tempo e entregar estrelas.                                           | Ver as fichas     |
| **Excluir cadastros**          | Excluir e restaurar cadastros.                                                           | Revisar cadastros |
| **Configurar**                 | Manter seções e equipes.                                                                 | Ver a lista       |

O que muda na prática:

- **Só com a lista,** a ficha abre reduzida, sem nascimento, familiares nem observações.
- **Ver só a própria seção** abre o módulo como **Minha seção**, só para consulta. Quem tem **Ver a lista** ou **Ver as fichas** já vê todos, e esta não muda nada.
- **Desligar vários de uma vez** pede **Movimentar** e **Revisar cadastros**.

### Controle de dados

| Permissão                          | O que permite                                                            | Precisa de              |
| ---------------------------------- | ------------------------------------------------------------------------ | ----------------------- |
| **Ver o Controle de dados** (P)    | Ver a situação dos itens de cada pessoa, com os responsáveis dos jovens. | Ver a lista             |
| **Marcar o Controle de dados** (P) | Registrar e excluir a situação dos itens, inclusive os acessos removidos. | Ver o Controle de dados |
| **Configurar o Controle de dados** | Criar e mudar itens, validades e instruções.                             | Ver o Controle de dados |

Padronizar uma coluna inteira pede as duas últimas.

## Frequência, formação e presença

| Permissão                         | O que permite                                                         | Precisa de       |
| --------------------------------- | --------------------------------------------------------------------- | ---------------- |
| **Ver a frequência** (P)          | Ver as grades de jovens e adultos.                                    | Ver a lista      |
| **Lançar a frequência**           | Fazer a chamada, conferir faltas e incluir datas.                     | Ver a frequência |
| **Configurar a frequência**       | Definir os períodos de atividade e as regras.                         | Ver a frequência |
| **Ver a formação** (P)            | Ver níveis, cursos e previsão dos adultos.                            |                  |
| **Mudar a formação**              | Registrar necessidades, inscrições e preços de cursos.                | Ver a formação   |
| **Responder presença por outros** | Responder à previsão de qualquer adulto, também em dias que passaram. |                  |

- **Ver a formação** traz o nome dos adultos, mesmo sem **Ver a lista**.
- Quem responde só por si não precisa de permissão.

## Ações

| Permissão                              | O que permite                                                                                            | Precisa de         |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------ |
| **Ver as Ações**                       | Ver o calendário, o acompanhamento e os relatórios, e comentar.                                          |                    |
| **Marcar as próprias**                 | Marcar o andamento das ações e dos eventos pelos quais a pessoa responde.                                | Ver as Ações       |
| **Marcar todas**                       | Marcar as de qualquer responsável e dizer se um evento aconteceu.                                        | Marcar as próprias |
| **Criar**                              | Com o ano em rascunho, criar ações e eventos e mudar os que criou ou pelos quais responde.               | Ver as Ações       |
| **Mudar qualquer ação**                | Mudar e excluir ações de todos. Com o ano aprovado, também criar e cancelar.                             | Criar              |
| **Mudar qualquer evento**              | Mudar e excluir eventos de todos. Com o ano aprovado, também criar, duplicar e cancelar.                 | Criar              |
| **Revisar**                            | Conferir o que outros gravaram e aprovar, reabrir ou encerrar o ano.                                     | Ver as Ações       |
| **Planejar o ano**                     | Cuidar do Plano de Grupo, do plano do ano, dos supersábados, do local dos sábados e da seção de serviço. | Ver as Ações       |
| **Corrigir o Plano de Grupo aprovado** | Mudar indicadores, diagnóstico e metas depois da aprovação.                                              | Planejar o ano     |
| **Configurar**                         | Manter áreas, órgãos, cores e ordem.                                                                     | Ver as Ações       |

Para "as próprias", o Gestão usa o cadastro ligado ao acesso.

Com o ano **aprovado**, só quem muda qualquer ação ou evento cria e altera. Os responsáveis continuam marcando. Com o ano **encerrado**, ninguém altera nada, nem as marcas.

## Reserva de espaços

| Permissão                       | O que permite                                                           |
| ------------------------------- | ----------------------------------------------------------------------- |
| **Reservar por qualquer seção** | Reservar e mudar reservas de todas as seções, também em datas passadas. |
| **Confirmar pedidos**           | Confirmar os pedidos de espaço feitos à Comunidade.                     |
| **Configurar espaços**          | Manter os espaços e os formulários de pedido.                           |

Nenhuma precisa de **Ver as Ações**.

## Inventário

| Permissão                     | O que permite                                                                  | Precisa de       |
| ----------------------------- | ------------------------------------------------------------------------------ | ---------------- |
| **Ver o inventário**          | Ver materiais e movimentações e imprimir a folha de conferência.               |                  |
| **Movimentar**                | Registrar entradas, retiradas, transferências, baixas e correções de contagem. | Ver o inventário |
| **Cadastrar materiais**       | Cadastrar e mudar materiais e controlá-los por peça.                           | Movimentar       |
| **Revisar**                   | Conferir as movimentações dos outros e as do celular.                          | Ver o inventário |
| **Configurar**                | Manter divisões e famílias, ordenar materiais e juntar cadastros repetidos.    | Ver o inventário |
| **Definir preços da Lojinha** | Pôr materiais à venda e mudar o preço.                                         | Ver o inventário |

- **Corrigir ou recusar uma movimentação** pede **Revisar** e **Movimentar**, porque mexe no estoque.
- O que vem do [registro pelo celular](registrar-pelo-celular.md) fica para revisar, mesmo de quem revisa.

## Gestão

| Permissão                       | O que permite                                                          | Precisa de     |
| ------------------------------- | ---------------------------------------------------------------------- | -------------- |
| **Ajustar permissões** (P)      | Mudar as permissões de qualquer pessoa, inclusive as próprias.         |                |
| **Ver o histórico** (P)         | Ver quem mudou o quê, em **Configurações › Histórico** de cada módulo. |                |
| **Exportar dados** (P)          | Baixar planilhas do que a pessoa já vê.                                |                |
| **Importar dados**              | Enviar planilhas nos módulos em que a pessoa pode mudar tudo.          | Exportar dados |
| **Publicar as contas no site**  | Escolher até que mês as contas do ano aparecem no site, em somas.      |                |
| **Publicar a contagem no site** | Mostrar no site quantos associados o Grupo tem.                        |                |

### Ajustar permissões

É a permissão mais forte: quem a tem pode dar a si qualquer outra. Reserve para uma ou duas pessoas.

### O que aparece no histórico

**Ver o histórico** sozinha não mostra nada. Cada mudança aparece conforme o que a pessoa já vê:

| Mudança                                        | Aparece para quem tem                    | Sem outra permissão                                     |
| ---------------------------------------------- | ---------------------------------------- | ------------------------------------------------------- |
| Dívidas                                        | Ver dívidas sem nome                     | Sem **Ver quem deve**, mostra "Nome oculto".            |
| Mensalidades                                   | Ver mensalidades                         | Sem **Ver quem deve**, mostra "Nome oculto".            |
| Lançamentos, extrato e cadastros do Financeiro | Ver lançamentos                          | Sem **Ver recibos**, não mostra o nome no recibo.       |
| Fichas e inscrições                            | Ver as fichas, ou Ver só a própria seção | Sem **Ver quem deve**, não mostra valores da inscrição. |
| Controle, frequência e formação                | A permissão de ver cada um               | Não aparece.                                            |
| Ações                                          | Ver as Ações                             | Não aparece.                                            |
| Inventário                                     | Ver o inventário                         | Não aparece.                                            |

Quem fez a mudança aparece sempre.

### Exportar e importar

Um arquivo baixado sai do Gestão e não volta, com dados de jovens dentro. Por isso, exportar é separado de ver. O que cada importação exige está em [como importar e exportar dados](importar-e-exportar-dados.md).

## Tarefas que precisam de mais de uma permissão

| Tarefa                                    | Permissões                                                   | Se faltar uma                                             |
| ----------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------- |
| Inscrever um jovem até o fim              | **Inscrever**, **Marcar o Controle de dados** e **Lançar**   | A inscrição espera, e a tela diz quem pode fazer o passo. |
| Desligar e registrar os acessos removidos | **Movimentar** (Associados) e **Marcar o Controle de dados** | O desligamento conclui, e os acessos ficam pendentes.     |
| Conferir dívidas ao desligar              | **Ver mensalidades** e **Ver quem deve**                     | A tela diz a quem perguntar.                              |
| Incluir um evento na frequência           | **Lançar a frequência** e **Criar** (Ações)                  | Dá para incluir uma data avulsa.                          |
