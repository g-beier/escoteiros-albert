---
title: Acompanhar as mensalidades
summary: Confira quem pagou cada mês, marque isenções e combine valores individuais.
module: financeiro
order: 5
---

O controle do ano fica em [**Mensalidades**](/financeiro/mensalidades/controle), com uma linha por associado e uma coluna por mês, de março a dezembro. Só altera a grade quem tem a permissão **Mudar mensalidades**. Sem a permissão **Ver quem deve**, as linhas aparecem como "Associado 3", sem o nome.

## Registrar o pagamento

O dinheiro entra por um lançamento. A grade só mostra a situação do mês.

1. [Registre o lançamento](registrar-um-lancamento.md) na rubrica de mensalidade e preencha o **Associado**.
2. Na grade, o mês aparece tracejado: é um pagamento a confirmar.
3. Clique no mês, confira em **Rateios de mensalidade vinculados** se o pagamento é aquele e escolha **Pago**.

A escolha é salva na hora.

![Grade de mensalidades, com uma linha por jovem e uma coluna por mês.](imagens/mensalidades-grade.webp "1. Tracejado, pagamento a confirmar. 2. Mês atrasado.")

![Situação da mensalidade de abril, com o pagamento encontrado já marcado.](imagens/mensalidades-situacao.webp "O pagamento de abril já vem marcado. Confira e escolha Pago.")

## Escolher a situação do mês

| Situação     | Quando usar                                                                      |
| ------------ | -------------------------------------------------------------------------------- |
| **Pago**     | O mês foi pago.                                                                  |
| **Atenção**  | Há algo a resolver, como um pagamento parcial. Explique em **Observação**.       |
| **Não pago** | O mês não foi pago e vira dívida em [Devedores](cobrar-e-receber-uma-divida.md). |
| **Isento**   | O mês não será cobrado.                                                          |

O mês que passa do vencimento sem registro aparece como **atrasado**. Isso é calculado: não precisa marcar. **Limpar** desfaz a marca.

Quando a dívida de um mês **Não pago** for recebida, o mês passa a **Pago** sozinho. Para a dívida ser criada, a rubrica de mensalidade e o valor do ano precisam estar [configurados](configurar-o-financeiro.md#valores-das-mensalidades).

## Ver quem está atrasado

1. Clique em **Só com atrasos**.
2. Para ver irmãos juntos, use **Agrupar por** e escolha **Responsável**. Para separar por seção, escolha **Seção**.

## Isentar uma pessoa no ano

1. No menu da linha, escolha **Isentar em** (com o ano).
2. Informe o **Motivo**, como "Bolsa", e clique em **Isentar**.

A pessoa sai da grade e aparece em **Mostrar ocultos**. A isenção vale só para aquele ano. Para desfazer, use **Remover isenção** no mesmo menu.

Adultos já são isentos. Se um adulto paga, abra **Mostrar ocultos** e escolha **Paga mensalidade** no menu da linha dele.

## Combinar um valor diferente

1. No menu da linha, escolha **Valor individual em** (com o ano).
2. Informe a **Mensalidade** e o **Motivo** e clique em **Salvar**.

O valor individual vale no lugar do valor do ano e do desconto de irmãos.

## Problemas comuns

| Situação                              | O que fazer                                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------- |
| Lancei o pagamento e o mês não mudou  | Confira se o lançamento está na rubrica de mensalidade e com o **Associado** preenchido. |
| A pessoa não aparece                  | Clique em **Mostrar ocultos**. Quem ainda tem registro provisório não é cobrado.         |
| Um mês aparece "fora do grupo"        | A pessoa não estava ativa naquele mês. Confira **Entradas e saídas…** no menu da linha.  |
| Não aparecem o previsto e o em aberto | Falta o valor do ano em **Configurações › Mensalidades**.                                |
