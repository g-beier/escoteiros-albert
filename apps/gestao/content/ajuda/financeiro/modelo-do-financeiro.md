---
title: Modelo do Financeiro
summary: Como contas, lançamentos, rateios, extrato, mensalidades e dívidas se relacionam.
module: financeiro
order: 1
---

## Conta, lançamento e rateio

| Conceito | O que representa | Exemplo |
| --- | --- | --- |
| **Conta** | Onde a movimentação financeira foi registrada. | Conta corrente, poupança ou caixa. |
| **Lançamento** | A movimentação em uma conta, com data, nome, valor e forma de pagamento. | Um PIX recebido no valor de R$ 150. |
| **Rateio** | Parte de um lançamento, classificada em uma rubrica e, quando couber, vinculada a um associado. | R$ 80 de mensalidade e R$ 70 de inscrição em atividade no mesmo PIX. |
| **Rubrica** | Classificação gerencial de receita ou despesa, organizada em grupos e subgrupos. | Mensalidades, atividades ou materiais. |
| **Conta contábil** | Código do plano de contas contábil usado para classificar o registro na exportação. | Duas rubricas gerenciais podem usar a mesma conta contábil. |

A visão **Movimentações** reúne lançamentos. O **Detalhamento** mostra os rateios, e o **Realizado** agrupa valores por rubrica e mês. São três modos de consultar os mesmos registros financeiros.

## Extrato e conciliação

A **linha do extrato** representa o que o banco informou no arquivo OFX. O **lançamento** registra a finalidade da movimentação no Gestão. A **conciliação** liga os dois lados na mesma conta, com valores que fecham. Uma linha pode corresponder a vários lançamentos, e várias linhas podem compor um lançamento.

Por exemplo, o banco pode mostrar um único débito para dois compromissos registrados separadamente pela tesouraria. A conciliação mantém os dois lançamentos e vincula o total ao débito. Veja [como importar e conciliar o extrato](conciliar-o-mes.md).

## Mensalidades e contas a receber

A **mensalidade** é acompanhada por associado, ano e mês. O vencimento configurado ajuda a identificar atraso. Um rateio na rubrica de mensalidade vinculado ao associado pode gerar uma sugestão de pagamento na grade. Um rateio pode cobrir vários meses, e um mês pode reunir vários rateios. Uma mensalidade marcada **Não pago** pode gerar uma dívida, desde que o valor e a rubrica estejam configurados.

Em **Devedores**, cada linha representa um valor a receber numa rubrica, como mensalidade, atividade ou Lojinha. Uma dívida pode ser recebida em parcelas. Cada parcela é registrada em um lançamento com rateio vinculado à dívida, e a situação passa de **Em aberto** a **Parcial** ou **Quitada** conforme os recebimentos. Ao quitar uma dívida de mensalidade, o mês correspondente passa a **Pago**.

## Documentos e integração com Inventário

A situação **Documentos** acompanha o arquivamento físico do comprovante. O **anexo** guarda uma cópia digital no lançamento. A tela **Comprovantes** reúne notas fiscais das receitas e recibos emitidos pelo Grupo.

Nas vendas da Lojinha, cada item registra lote, quantidade e preço. Ao registrar a venda, o Inventário dá baixa na quantidade vendida. Uma venda a receber gera dívida, e o caixa registra os valores à medida que forem recebidos. Veja [como registrar vendas da Lojinha](../inventario/registrar-venda-da-lojinha.md) e a [apresentação do Financeiro](visao-geral-financeiro.md).
