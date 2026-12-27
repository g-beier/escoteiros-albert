---
title: Configurar o Financeiro
summary: Cadastre contas, rubricas e formas de pagamento e defina os valores das mensalidades do ano.
module: financeiro
order: 10
---

As opções ficam em [**Configurações**](/financeiro/configuracoes), uma aba para cada assunto. Só o Editor e o Administrador do Financeiro veem essa área.

Contas, rubricas e formas de pagamento que não se usam mais podem ser **inativadas**: somem dos novos lançamentos e continuam nos antigos.

## Contas

1. Abra [**Contas**](/financeiro/configuracoes/contas) e crie uma conta para cada lugar onde o dinheiro fica, como banco, poupança e caixa.
2. Preencha o **Nome** e o **Tipo**. Banco, agência e número ajudam a reconhecer o extrato.
3. Informe o **Saldo inicial** e a **Data de início**: quanto havia na conta naquele dia.
4. Clique em **Cadastrar conta**.

Se o saldo do Gestão não bate com o do banco desde o começo, confira esses dois campos.

## Formas de pagamento

Em [**Formas de pagamento**](/financeiro/configuracoes/formas), cadastre Pix, dinheiro, cartão e outras. A **Conta padrão (opcional)** já vem preenchida nos novos lançamentos, como Dinheiro no Caixa.

## Rubricas

As [**Rubricas**](/financeiro/configuracoes/rubricas) dizem para que foi o dinheiro. Elas ficam em árvore, umas dentro das outras.

1. Para criar, abra o menu da rubrica de cima e escolha **Nova rubrica dentro desta**.
2. Para mudar de lugar, arraste pela alça ou use **Mover para dentro de…** no menu.
3. Nas receitas, marque **Venda** se a rubrica vende itens do Inventário e **Doação** se ela exige recibo.
4. Clique em **Salvar alterações**. Antes disso, nada é gravado, e **Descartar** desfaz tudo.

![Rubricas em árvore, com as rubricas do Programa dentro dela.](imagens/rubricas-arvore.webp "Os seis pontos à esquerda são a alça para arrastar. Na Lojinha, Venda está ligada.")

**Cuidado ao excluir:** os rateios da rubrica excluída passam para a rubrica de cima, e isso não pode ser desfeito. Na dúvida, use **Inativar**.

## Valores das mensalidades

Faça uma vez por ano, antes de março.

1. Abra [**Mensalidades**](/financeiro/configuracoes/mensalidades) e confira a **Regra de vencimento** e a **Rubrica de mensalidade**.
2. Em **Valor e desconto por ano**, escolha o **Ano** e informe o **Valor mensal**.
3. Se houver desconto para quem paga o ano todo de uma vez, preencha **Desconto no pagamento integral (%)** e **Prazo para o desconto**.
4. Se houver desconto para irmãos, preencha **Desconto de irmãos (%)** e escolha a partir de qual irmão ele vale. Irmãos são os jovens com o mesmo responsável financeiro no cadastro.
5. Confira os totais que a tela calcula e clique em **Salvar alterações**.

Na mesma aba, **Registro escoteiro** guarda os valores sugeridos na inscrição e nos lançamentos de registro.

## Assinatura dos recibos

Em [**Comprovantes**](/financeiro/configuracoes/comprovantes), o Administrador do Financeiro informa o nome e o CPF do presidente e envia a imagem da assinatura. Sem ela, não dá para [emitir recibo de doação](emitir-um-recibo.md). Atualize quando a presidência mudar.

Na mesma aba, os **Grupos de rubricas para notas fiscais** definem quais receitas são somadas na conferência de notas em Comprovantes.
