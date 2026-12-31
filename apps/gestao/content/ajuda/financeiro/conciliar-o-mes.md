---
title: Importar e conciliar o extrato do mês
summary: Trazer o extrato OFX do banco e ligar cada linha ao lançamento, até o mês fechar com o saldo do banco.
module: financeiro
owner: Tesouraria (quem concilia o extrato)
execution: Uma vez por mês, por conta bancária, depois que o banco fecha o mês
updated: 2026-12-29
order: 4
---

## Objetivo

Conferir que tudo o que passou pela conta do banco está lançado no Gestão, e que o saldo calculado pelo Gestão é o
mesmo do extrato. Quando a tela diz **O período fecha com o extrato**, o mês daquela conta está conferido.

## O que precisa

- Permissão de conciliar o extrato.
- O extrato do mês em **OFX**. No site ou aplicativo do banco, procure “Exportar extrato” e escolha OFX (às vezes
  aparece como Money ou Quicken).
- Na primeira vez de cada conta: o saldo da conta no dia anterior ao primeiro extrato, para cadastrar em
  **Configurações › Contas** (saldo inicial e data).

## Passo a passo

### 1. Importar o extrato

1. Em **Financeiro › Extrato**, clique em **Importar extrato**.
2. Escolha a **Conta** e depois o **Arquivo do extrato**. Nada é gravado ainda.
3. Leia a **Conferência**:
   - **Novas** entram; **já importadas** são puladas sozinhas.
   - **Possíveis repetidas** têm a mesma data e valor de uma linha já importada. Ficam de fora; marque só as que
     forem movimentos diferentes de verdade.
   - Em **Saldos**, um aviso âmbar não impede a importação. Na primeira importação de uma conta sem saldo inicial,
     ele sempre aparece: cadastre o saldo inicial da conta.
   - Se o Gestão avisar que **o arquivo parece ser de outro banco**, confira se escolheu a conta certa.
4. No rodapé, confira a frase “Entram N linhas em …” e clique em **Importar N linhas**.

![Conferência de um extrato com duas linhas novas e duas já importadas.](imagens/extrato-conferencia.webp "Duas linhas entram e duas são puladas. O saldo encaixa com o da conta.")

Depois de importar, a tela abre a conciliação no período do arquivo.

### 2. Conciliar

1. Em **Financeiro › Extrato**, a faixa de meses mostra o que falta em cada um. O mês aberto é o da linha
   mais antiga ainda pendente. Logo abaixo, a tela diz quantas linhas faltam e, quando há os saldos, a diferença.
2. À esquerda ficam as linhas do extrato; à direita, a linha escolhida. Ao resolver uma, a próxima abre sozinha.
3. **Aceitar as do mesmo dia** liga de uma vez os pares com o mesmo valor no mesmo dia (o aviso traz **Desfazer**).
4. Para cada linha que sobrar, escolha à direita:
   - **Vincular a um lançamento**: o par sugerido já vem marcado; confira e clique em **Vincular**. Dá para marcar
     vários lançamentos, desde que a soma seja igual à da linha, e buscar outros por nome ou valor. Se a sugestão
     estiver errada, **Não é este** a descarta. Os dados do banco são os que valem: o lançamento fica com a **data** e a
     **conta** do extrato, e a tela mostra o que muda. No **Nome do lançamento**, escolha o do Gestão, o do extrato ou
     escreva outro.
   - **Criar lançamento**: confira o nome, a forma de pagamento e a rubrica. Para dividir entre rubricas ou indicar o
     associado, use **Abrir formulário completo**.
   - **Ignorar**: quando a linha não é um movimento de verdade (transferência entre contas próprias, estorno que se
     anula, linha duplicada).
5. Várias linhas de uma vez: marque as caixas à esquerda. A do topo marca todas; com Shift, um clique marca todas até
   ali. O painel passa a valer para todas: criar um lançamento para cada uma, vincular a um lançamento só (a soma
   precisa bater) ou ignorar. Se alguma já parecer ter lançamento, a tela avisa antes de criar e oferece desmarcá-la.
6. Em **Lançamentos sem linha no extrato** está o que foi lançado e não apareceu no banco. Pagou em dinheiro? **Não
   passa pelo banco**. Conta errada? No **⋯**, **Trocar conta…**.
7. Lançamentos **Sem conta (A definir)** podem ser vinculados a qualquer conta: ao vincular, passam para ela.

![Conciliação do mês, com a situação do período, as linhas do extrato à esquerda e a linha escolhida à direita.](imagens/extrato-conciliar.webp "1. Quantas linhas faltam. 2. Aceita os pares do mesmo dia. 3. O que fazer com a linha escolhida.")

### 3. Fechar o mês

Quando não houver nada pendente, a faixa do topo mostra **O período fecha com o extrato**. Se ainda faltar algum
valor, as linhas abertas mostram de onde ele vem.

## Problemas comuns

| Situação                                           | O que fazer                                                                                        |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| “Ainda não dá para conferir o saldo deste período” | Falta o saldo inicial: cadastre-o em **Configurações › Contas**, ou importe o extrato anterior.    |
| Importei o arquivo na conta errada                 | Em **Importar extrato**, na lista **Importações recentes**, use **Desfazer**.                      |
| Uma linha antiga “não veio neste arquivo”          | Acontece com extrato parcial. Deixe como está, ou marque para ignorá-la ao importar.               |
| Vinculei o par errado                              | Em **Resolvidas**, abra a linha e use **Desfazer vínculo**: data, conta e nome voltam ao que eram. |
| Ignorei uma linha por engano                       | Em **Resolvidas**, abra a linha e use **Reabrir**.                                                 |
