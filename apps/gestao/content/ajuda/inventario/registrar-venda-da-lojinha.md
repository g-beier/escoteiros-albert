---
title: Como registrar vendas da Lojinha
summary: Disponibilize lotes para venda, registre o recebimento ou a dívida no Financeiro e confira a baixa no Inventário.
module: inventario
order: 4
---

A venda com itens liga a receita ou a dívida ao lote de onde as unidades saíram. É possível preparar um lote com acesso de edição ao Inventário e registrar a venda com acesso de escrita no Financeiro.

Antes de começar, confira se o lote tem saldo e se há uma rubrica de receita habilitada para venda de itens. Quem edita as rubricas pode habilitar a opção **Venda** em **Financeiro › Configurações › Rubricas**.

## Disponibilizar um lote

1. Em [**Materiais**](/inventario/materiais), abra a ficha de um material controlado por quantidade. No menu do lote, selecione **Pôr à venda na Lojinha…**.
2. Informe o preço unitário de venda e confira a quantidade que ficará disponível. Se só parte do lote for posta à venda, essa quantidade fica separada no estoque. Selecione **Salvar** e confira o indicador **À venda**.

## Registrar a venda

1. No [novo lançamento do Financeiro](/financeiro/lancamentos/novo), selecione **Entrada (receita)** e a rubrica da Lojinha. Em **Itens vendidos**, escolha **Adicionar item** e selecione o lote pela identificação e pela divisão.
2. Informe a quantidade vendida e confira o preço unitário. O sistema sugere o preço do lote e calcula o valor dos itens.
3. Informe quanto entrou e conclua conforme o pagamento.
   - **Integral.** Confira os valores e escolha **Salvar lançamento**.
   - **Parcial.** Vincule o associado, use **Criar dívida com a diferença** e escolha **Salvar lançamento**. Confira a parcela em aberto em [**Devedores**](/financeiro/mensalidades/devedores).
   - **Tudo a receber.** Vincule o associado, use **Criar dívida com a diferença** e confirme em **Lançar dívida**. Confira o valor total da venda em **Devedores**.

![Rubrica da Lojinha com dois lenços vendidos.](imagens/venda-itens.webp "1. O lote de onde sai o item. 2. Quantas unidades. O valor é calculado.")

## Conferir a saída

Abra o **Histórico** do material ou [**Movimentações**](/inventario/movimentacoes). A venda com itens reduz o estoque quando é registrada, inclusive quando fica a receber. Quando há lançamento vinculado, o histórico oferece **ver lançamento**. A venda já gera a baixa, então uma segunda saída duplicaria a redução do estoque.

Se for preciso corrigir a quantidade vendida, edite a venda no Financeiro para que o estoque reflita a diferença. Ao excluir um lançamento de venda, o sistema devolve as unidades aos lotes correspondentes.
