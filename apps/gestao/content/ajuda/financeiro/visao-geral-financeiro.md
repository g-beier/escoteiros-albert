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

A **conciliação** liga os lançamentos às linhas do extrato bancário importadas em formato OFX. Essa ligação permite conferir quais movimentações do banco já têm um registro correspondente no Gestão. O lançamento guarda o contexto do pagamento, incluindo seus rateios e o número dos documentos.

Um **valor a receber** fica na conta do associado em **Devedores** até ser quitado, inclusive quando o pagamento ocorre em parcelas. As mensalidades também têm um controle por mês, em que é possível distinguir pagamentos, isenções e pendências.

As vendas da Lojinha com itens vinculam o registro financeiro à baixa no estoque. Consulte [como registrar vendas da Lojinha](../inventario/registrar-venda-da-lojinha.md) para preparar os lotes, lançar a venda e conferir a baixa.

## Onde consultar o Financeiro

- [**Resumo**](/financeiro) responde a três perguntas: como foi o ano, onde está o dinheiro e o que falta resolver. Mostra receitas, despesas e resultado, o saldo de cada conta, as mensalidades atrasadas, os valores em aberto e os documentos e notas pendentes. **Valores mês a mês** abre a tabela com o saldo e o acumulado.
- [**Lançamentos**](/financeiro/lancamentos/movimentacoes) reúne três visões. **Movimentações** mostra um lançamento por linha, **Detalhamento** mostra os rateios e **Realizado** consolida os valores por rubrica e mês.
- [**Extrato**](/financeiro/extrato/conciliar) reúne a importação do extrato bancário e a conferência das movimentações com os lançamentos.
- [**Mensalidades**](/financeiro/mensalidades/controle) mostra a situação de cada associado ao longo do ano. Em [**Devedores**](/financeiro/mensalidades/devedores) ficam as dívidas e os recebimentos vinculados a elas.
- [**Comprovantes**](/financeiro/comprovantes) reúne as notas fiscais das receitas e os recibos de doação e de pagamento emitidos pelo grupo.

![Resumo do Financeiro, com receitas, despesas, gráfico por mês e saldo das contas.](imagens/resumo.webp "O Resumo do ano. Mais abaixo, na tela, fica o que falta resolver.")

## Guias do Financeiro

### Dia a dia

1. [Registre um lançamento](registrar-um-lancamento.md) a cada receita ou despesa.
2. [Sinalize um lançamento para revisão](sinalizar-lancamento-para-revisar.md) quando houver dados a conferir ou completar.
3. [Acompanhe as mensalidades](acompanhar-as-mensalidades.md) para saber quem pagou cada mês.
4. [Cobre e receba uma dívida](cobrar-e-receber-uma-divida.md), de uma vez ou em partes.
5. [Emita recibos e confira as notas](emitir-um-recibo.md) para documentar doações e pagamentos.

### Fechamento e configuração

1. [Importe e concilie o extrato do mês](conciliar-o-mes.md) para comparar os lançamentos com as movimentações do banco.
2. [Exporte para planilha ou contabilidade](exportar-para-planilha-ou-contabilidade.md) quando alguém precisar dos números fora do Gestão.
3. [Publique as contas no site](publicar-contas-no-site.md) para prestar contas à comunidade.
4. [Configure o Financeiro](configurar-o-financeiro.md) com as contas, as rubricas e os valores das mensalidades.
