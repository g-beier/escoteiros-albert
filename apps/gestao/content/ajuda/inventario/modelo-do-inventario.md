---
title: Modelo do Inventário
summary: Como materiais, peças, lotes, divisões e movimentações formam o saldo e o histórico do patrimônio.
module: inventario
order: 1
---

## Cadastro e estoque

| Conceito | O que representa | Exemplo |
| --- | --- | --- |
| **Material** | Cadastro do tipo de bem, com controle por peça ou por quantidade. | Barraca de quatro lugares ou caneca de alumínio. |
| **Peça** | Unidade acompanhada individualmente, com divisão, condição e histórico próprios. Pode receber etiqueta. | Uma barraca identificada como GEAS-001-0003. |
| **Lote** | Saldo de unidades do mesmo material com características compatíveis, como divisão, condição, variação e validade. | Oito canecas boas na cozinha e duas em condição ruim no depósito, em lotes distintos. |
| **Família** | Agrupamento de materiais que compartilham o código de família usado nas etiquetas. | Diferentes modelos de barracas na mesma família. |
| **Divisão** | Local em que a peça ou o lote fica guardado. Pode incluir subdivisões. | Sede › Cozinha › Estante de canecas. |
| **Consumível** | Material por quantidade que vai sendo usado. Pode ter estoque mínimo, e seus lotes podem ter validade. | Pilhas ou materiais de primeiros socorros. |

O **valor estimado** registra o valor patrimonial por unidade. O **preço de venda** pertence ao lote marcado para a Lojinha. Parte de um lote pode ser colocada à venda e passar a ter seu próprio saldo.

## Movimentações e saldo

A **movimentação** documenta um fato que alterou o estoque, a localização, a condição ou os dados do bem. O histórico explica como a quantidade atual foi formada.

| Movimentação | Efeito |
| --- | --- |
| **Entrada** | Registra a chegada de uma peça ou de unidades para um lote, com dados como data de entrada, origem e valor estimado. |
| **Transferência** | Move uma peça ou parte de um lote entre divisões. O total do material no Grupo é preservado. |
| **Mudança de condição** | Registra o novo estado da peça ou das unidades do lote, como **Em manutenção**. |
| **Baixa** | Retira definitivamente uma peça ou quantidade, com motivo, como consumo, descarte ou extravio. |
| **Ajuste** | Corrige a quantidade registrada depois que se confirma um erro de contagem ou de lançamento. |

Movimentações de colaboradores e do registro rápido já alteram o estoque quando são salvas. A marca **Para revisar** mantém o registro visível para conferência. A folha de conferência organiza peças e lotes por divisão e dá apoio à contagem física.

## Venda e integração com o Financeiro

Um item vendido no Financeiro aponta para um lote à venda, a quantidade e o preço. A venda reduz o lote quando registrada, inclusive se ficar a receber. O recebimento posterior trata da dívida financeira. Se a quantidade da venda for corrigida, o Inventário recebe a diferença. A exclusão do lançamento de venda devolve as unidades.

Consulte os guias de [entrada](registrar-entrada-de-material.md), [retiradas, baixas e correções](registrar-saida-de-material.md) e [vendas da Lojinha](registrar-venda-da-lojinha.md).
