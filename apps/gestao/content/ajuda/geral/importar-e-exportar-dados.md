---
title: Como importar e exportar dados em planilha
summary: Baixar os dados atuais, corrigir ou completar numa planilha e enviar de volta, conferindo antes o que muda.
module: geral
order: 7
---

A tela fica em **menu da conta › Administração ›** [**Importar dados**](/importar). Só aparece para quem tem permissão de importar: quem pode mudar materiais, revisar, configurar e definir preços no Inventário, quem pode revisar, movimentar e configurar tudo no Associados, inclusive controle e frequência, quem pode mudar em lote e configurar tudo no Financeiro, inclusive mensalidades e dívidas, e quem pode mudar, revisar, planejar e configurar tudo nas Ações e nos espaços. Cada um importa só os arquivos dos seus módulos. Os de formação pedem também editar o plano de formação, e o de previsão, responder a presença por outros.

Para o extrato do banco, siga [importar e conciliar o extrato do mês](../financeiro/conciliar-o-mes.md).

## Baixar os dados

- **Um arquivo:** em **Modelos e dados atuais**, abra o módulo e clique em **Dados atuais**.
- **Tudo:** clique em **Exportar tudo (ZIP)**. Vêm os módulos que você pode ver.

Os arquivos têm dados pessoais, inclusive de jovens. Guarde-os em lugar protegido, não envie por grupos de mensagem e apague-os depois de usar.

O ZIP não traz usuários, extratos e conciliação, recibos, anexos nem histórico de alterações. Os comentários das Ações vão, mas não o que cada pessoa já leu.

O ZIP tem dados pessoais. Os comentários são texto livre e podem citar jovens: guarde o arquivo com cuidado e não o encaminhe.

## Preparar a planilha

1. Baixe os **Dados atuais** para corrigir o que já existe, ou o **Modelo** para começar do zero.
2. Edite sem mudar os títulos das colunas nem a coluna **id**, que liga a linha ao cadastro.
3. Salve em **CSV**.

O **Contrato (.md)** explica cada coluna. Entregue-o junto com a planilha a quem for converter os dados.

Uma célula vazia mantém o que já está no Gestão. Quatro casos são diferentes:

- **Inventário:** os arquivos substituem o inventário inteiro. Envie todos juntos, com a lista completa. Depois que houver movimentações registradas no Gestão, essa importação não é mais aceita.
- **Movimentações e vida escoteira dos associados:** as linhas de uma pessoa substituem as que ela já tem. Envie o histórico completo de cada pessoa que estiver no arquivo.
- **Plano de formação:** as linhas e as necessidades de uma pessoa substituem as que ela já tem. Envie todas as dela.
- **Lançamentos e itens vendidos da Lojinha:** os arquivos só criam. Não corrigem os que existem, e a venda importada não dá baixa no estoque.

## Importar

1. Solte os arquivos em **Arquivos CSV** ou escolha-os no computador. Nada é gravado ainda.
2. Se a tela pedir, indique as seções, rubricas ou responsáveis que ela não reconheceu.
3. Confira cada arquivo: **Nova**, **Atualiza**, **Igual** ou **Erro**. Nas linhas que atualizam, o valor antigo aparece riscado ao lado do novo.
4. Em **Erros**, leia o motivo. Use **Corrigir** quando o botão aparecer, ou ajuste a planilha e envie o arquivo de novo.
5. Clique em **Importar**. O botão mostra quantas linhas entram.

As linhas com erro ficam de fora.

![Conferência de um arquivo com duas pessoas novas e uma linha com erro.](imagens/importar-conferencia.webp "Duas linhas entram. A outra fica de fora até ser corrigida: falta o ramo.")

## Conferir

Envie o mesmo arquivo de novo. Se tudo entrou, a tela mostra **Nada a importar**.
