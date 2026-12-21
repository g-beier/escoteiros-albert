---
title: Apresentação
summary: Como o módulo Financeiro reúne lançamentos, conciliação bancária, mensalidades e comprovantes.
module: financeiro
order: 0
---

O módulo **Financeiro** reúne os registros de receitas e despesas do Grupo Escoteiro. Ele ajuda a tesouraria a entender como o dinheiro entrou e saiu, conferir os registros com o extrato bancário e acompanhar valores a receber.

Consulte o [modelo do Financeiro](modelo-do-financeiro.md) para entender como os registros do módulo se relacionam.

## Contas, lançamentos e rubricas

A **conta** indica onde o dinheiro está, como o caixa ou uma conta corrente. Cada **lançamento** registra uma movimentação em uma conta. A **rubrica** indica a finalidade do valor, como mensalidades, atividades ou compra de materiais.

Quando uma movimentação reúne valores de finalidades diferentes, o lançamento pode ser dividido em **rateios**, cada um com sua rubrica. Por exemplo, uma transferência que paga a mensalidade e a inscrição em uma atividade pode aparecer como uma única movimentação no banco e como dois rateios no Financeiro.

## Conciliação e valores a receber

A **conciliação** liga os lançamentos às linhas do extrato bancário importadas em formato OFX. Essa ligação permite conferir quais movimentações do banco já têm um registro correspondente no Gestão. O lançamento guarda o contexto do pagamento, incluindo seus rateios e comprovantes anexados.

Um **valor a receber** fica na conta do associado em **Devedores** até ser quitado, inclusive quando o pagamento ocorre em parcelas. As mensalidades também têm um controle por mês, em que é possível distinguir pagamentos, isenções e pendências.

As vendas da Lojinha com itens vinculam o registro financeiro à baixa no estoque. Consulte [como registrar vendas da Lojinha](../inventario/registrar-venda-da-lojinha.md) para preparar os lotes, lançar a venda e conferir a baixa.

## Onde consultar o Financeiro

- [**Resumo**](/financeiro) apresenta os saldos das contas, os totais do ano e a evolução mês a mês.
- [**Lançamentos**](/financeiro/lancamentos/movimentacoes) reúne três visões. **Movimentações** mostra um lançamento por linha, **Detalhamento** mostra os rateios e **Realizado** consolida os valores por rubrica e mês.
- [**Extrato**](/financeiro/extrato/conciliar) reúne a importação do extrato bancário e a conferência das movimentações com os lançamentos.
- [**Mensalidades**](/financeiro/mensalidades/controle) mostra a situação de cada associado ao longo do ano. Em [**Devedores**](/financeiro/mensalidades/devedores) ficam as dívidas e os recebimentos vinculados a elas.
- [**Comprovantes**](/financeiro/recibos) reúne as notas fiscais das receitas e os recibos de doação e de pagamento emitidos pelo grupo.

## Guias de conferência

1. [Sinalize um lançamento para revisão](sinalizar-lancamento-para-revisar.md) quando houver dados a conferir ou completar.
2. [Importe e concilie o extrato do mês](conciliar-o-mes.md) para comparar os lançamentos com as movimentações do banco.
