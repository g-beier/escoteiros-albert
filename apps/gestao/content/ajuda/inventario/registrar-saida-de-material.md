---
title: Como registrar retiradas, baixas e correções
summary: Escolha a movimentação conforme o que aconteceu com o material e preserve o motivo no histórico.
module: inventario
order: 3
---

Comece pelo que aconteceu com o material. Uma saída definitiva é uma **baixa**. Uma diferença causada por contagem ou lançamento errado é uma **correção**. Essa escolha permite entender depois por que o saldo mudou.

| O que aconteceu                                                                              | Ação                                                                                                            |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Pilhas, gás ou outro consumível foram usados                                                 | **Consumir** no lote.                                                                                           |
| Uma peça ou unidades de um lote saíram do patrimônio por perda, extravio, descarte ou doação | **Dar baixa** e selecionar o motivo.                                                                            |
| O material continua no patrimônio e mudou de local ou condição                               | **Transferir** ou **Mudar condição**, conforme o caso.                                                          |
| O saldo estava errado, como numa entrada que registrou 12 unidades quando chegaram 10        | **Corrigir contagem…** no lote e explicar o erro.                                                               |
| O item foi vendido na Lojinha                                                                | [Registrar a venda no Financeiro](registrar-venda-da-lojinha.md). O estoque é baixado pelo lançamento da venda. |

## Registrar uma saída definitiva

1. Em [**Materiais**](/inventario/materiais), abra a ficha e identifique a peça pela etiqueta ou o lote pela divisão, condição e variação.
2. Para uma peça, abra o menu da unidade e escolha **Dar baixa**. Para um lote, clique em **Consumir** ou **Dar baixa** na linha correspondente. Se um consumível saiu por outro motivo, abra o menu do lote e use **Dar baixa (perda, descarte…)**.
3. Para um lote, informe a quantidade que saiu. Confira o motivo e descreva a ocorrência na observação quando ela ajudar na conferência. Confirme a ação.
4. Confira o saldo e o motivo no **Histórico**. Se toda a quantidade saiu, o lote deixa de aparecer na lista de lotes com unidades.

![Menu de um lote de consumível.](imagens/lote-menu.webp "1. Consumir, para o uso normal. 2. Corrigir contagem, só para registro errado.")

## Corrigir uma contagem registrada incorretamente

1. No menu do lote, escolha **Corrigir contagem…** e informe a **Quantidade contada**.
2. Se a quantidade diminuiu, confira a diferença que a tela mostra. Se as unidades saíram de fato, escolha **Registrar N como baixa** (o botão mostra a quantidade) e informe o motivo da saída.
3. Se você confirmou um erro no saldo anterior, preencha **Por que o registro estava errado?** e conclua em **Corrigir**. No **Histórico**, confira o ajuste com a quantidade anterior e a corrigida.

![Correção de contagem de 12 para 10 unidades.](imagens/lote-contagem.webp "Faltam 2 unidades. Se foram usadas, registre como consumo; se o registro estava errado, explique e use Corrigir.")

Para uma saída por venda, siga o [guia da Lojinha](registrar-venda-da-lojinha.md).
