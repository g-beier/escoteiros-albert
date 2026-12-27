---
title: Emitir recibos e conferir notas
summary: Dê o recibo ao doador ou a quem recebeu um pagamento, cancele um recibo errado e veja o que falta documentar.
module: financeiro
order: 7
---

Os recibos emitidos e as pendências do ano ficam em [**Comprovantes**](/financeiro/comprovantes). Emitem e cancelam recibos o Editor e o Administrador do Financeiro.

O recibo parte sempre de um lançamento. [Registre-o](registrar-um-lancamento.md) antes.

## Emitir um recibo de doação

Toda doação precisa de recibo, exceto a de empresa.

1. Em **Comprovantes**, veja **Doações sem recibo** e clique em **Emitir recibo…**. Você também pode abrir o lançamento e usar **Emitir recibo**.
2. Preencha o nome completo e o CPF ou CNPJ do doador.
3. Confira o **Valor**, a **Data do recebimento** e a **Forma de pagamento**.
4. Clique em **Emitir recibo**.
5. Na lista de recibos, clique em **PDF** e envie o arquivo ao doador. Ele já sai com a assinatura do presidente.

![Janela Emitir recibo de doação, com valor, data e forma de pagamento preenchidos.](imagens/recibo-doacao.webp "Valor, data e forma vêm do lançamento. Preencha o nome e o documento.")

## Registrar uma doação de empresa

1. Em **Doações sem recibo**, abra o menu da linha e escolha **Doação de empresa…**.
2. Informe o **Nome da empresa** e o **CNPJ**.
3. Clique em **Dispensar recibo**. A doação sai das pendências.

## Emitir um recibo de pagamento

Use quando o grupo paga alguém e precisa da assinatura de quem recebeu.

1. Abra o lançamento da despesa e, em **Recibos de pagamento**, clique em **Emitir recibo**.
2. Preencha o nome completo e o CPF ou CNPJ de quem recebeu.
3. Em **Referente a**, complete a frase do recibo, como "oficina de primeiros socorros do acampamento de julho". A prévia mostra como fica.
4. Clique em **Emitir recibo**, abra o **PDF**, imprima e peça a assinatura.

O número do recibo entra sozinho nas observações do lançamento.

## Corrigir um recibo errado

Um recibo emitido não pode ser editado. Cancele e emita outro.

1. No menu do recibo, escolha **Cancelar recibo…**.
2. Escreva o **Motivo** e clique em **Cancelar recibo**.
3. Emita um novo, com os dados certos.

O número cancelado não é usado de novo.

## Conferir as notas fiscais

Em **Notas fiscais**, a tela compara o que entrou no mês com o que já tem documento.

1. Clique no grupo de rubricas com valor em **Falta documentar** para ver os rateios daquele mês.
2. Abra o lançamento, preencha o **Número do documento** e marque **Documento do rateio arquivado**.

## Problemas comuns

| Situação                                    | O que fazer                                                                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Emitir recibo** não aparece em uma doação | Falta a assinatura do presidente. O Administrador do Financeiro cadastra em [**Configurações › Comprovantes**](/financeiro/configuracoes/comprovantes). |
| A doação não aparece como pendente          | A rubrica usada não está marcada como **Doação**. Veja [como configurar as rubricas](configurar-o-financeiro.md#rubricas).                              |
| Não consigo excluir o lançamento            | Ele tem recibo válido. Cancele o recibo antes.                                                                                                          |
