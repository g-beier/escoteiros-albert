---
title: Registrar um lançamento
summary: Anote uma receita ou uma despesa, divida o valor por rubricas e deixe pendente o que ainda não foi pago.
module: financeiro
order: 2
---

Os lançamentos ficam em [**Lançamentos**](/financeiro/lancamentos/movimentacoes). Registra lançamentos quem tem a permissão de lançar. O que grava quem não revisa já vale e fica **para revisar**.

Se o movimento já está no extrato importado, quem concilia pode criar o lançamento [pela conciliação](conciliar-o-mes.md), com data, valor e conta já preenchidos.

## Registrar uma receita ou despesa

1. Abra um [**novo lançamento**](/financeiro/lancamentos/novo).
2. Escolha se o dinheiro entrou ou saiu da conta.
3. Informe a **Data**, o nome e o **Valor total**. O nome é curto, como aparece no extrato: quem pagou, quem recebeu ou quem emitiu a nota.
4. Escolha a **Forma de pagamento** e confira a **Conta**.
5. Em **Rateio por rubricas**, escolha a **Rubrica**, escreva a **Descrição** e confira o **Valor**. É na descrição que entra o detalhe, como "Lanche do acampamento".
6. Se o valor for de uma pessoa, como uma mensalidade, preencha **Associado (opcional)**.
7. Quando aparecer **✓ Valores conferem**, clique em **Salvar lançamento**.

## Dividir o valor em mais de uma rubrica

Use quando um só pagamento cobre finalidades diferentes, como mensalidade e inscrição em uma atividade.

1. Informe o **Valor total** que passou pela conta.
2. Clique em **Adicionar rubrica** e preencha uma linha para cada finalidade.
3. Se sobrar **Diferença**, corrija os valores ou clique em **Lançar diferença na última rubrica**.

Só dá para salvar quando a soma do rateio é igual ao valor total.

![Lançamento de R$ 75,00 dividido em mensalidade e inscrição no acampamento.](imagens/lancamento-rateio.webp "1. Valor que passou pela conta. 2. Uma linha para cada rubrica; a escolhida abre ao lado. 3. A soma fecha, e já dá para salvar.")

## Quando só parte foi paga

1. No **Valor total**, informe só o que entrou.
2. Clique em **Adicionar dívida** e preencha a **Rubrica**, a **Descrição**, o **Associado** que fica devendo e o **Valor** que falta.
3. Salve. A parte que falta aparece em [**Devedores**](/financeiro/mensalidades/devedores) e não entra no caixa.

![Rateio com duas rubricas pagas e uma dívida aberta ao lado, com rubrica, descrição, valor e associado.](imagens/lancamento-divida.webp "A dívida fica na mesma lista, como fora do caixa, e não entra na soma do rateio.")

Se nada foi pago, deixe o valor total vazio, preencha só a linha de dívida e clique em **Lançar dívida**. Para receber depois, siga [como cobrar e receber uma dívida](cobrar-e-receber-uma-divida.md).

## Passar dinheiro de uma conta para outra

Use quando o dinheiro continua no grupo, como um saque do banco para o caixa. São dois lançamentos com o mesmo valor:

1. Uma **saída** na conta de origem, na rubrica **Simples transferência** das despesas.
2. Uma **entrada** na conta de destino, na rubrica **Simples transferência** das receitas.

## Registrar a nota ou o recibo

1. No rateio, preencha **Número do documento (opcional)**.
2. Depois de guardar o papel na pasta, marque **Documento do rateio arquivado**.

Essa marca informa que o papel foi arquivado. Ela não guarda uma cópia do documento.

## Corrigir ou excluir

1. Em **Movimentações**, busque o lançamento e abra-o.
2. Mude o que for preciso e clique em **Salvar alterações**, ou use **Excluir lançamento**.

## Problemas comuns

| Situação                             | O que fazer                                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| O botão de salvar não acende         | Confira se escolheu entrada ou saída, se todas as linhas estão preenchidas e se não há **Diferença**.                                       |
| Não consigo mudar o valor ou a conta | O valor veio de uma linha do extrato. Confira a linha na [conciliação](conciliar-o-mes.md).                                                 |
| Não consigo excluir                  | Quem não revisa só exclui lançamentos ainda não revisados nem sinalizados. Peça a quem revisa. Se o lançamento estiver ligado a uma dívida, só muda quem pode ver quem deve. Se houver recibo válido, cancele o recibo antes. |
| Vendi itens da Lojinha               | Siga o [guia da Lojinha](../inventario/registrar-venda-da-lojinha.md), para o estoque baixar junto.                                         |
| Não sei se está certo                | Salve e [sinalize para revisar](sinalizar-lancamento-para-revisar.md).                                                                      |
