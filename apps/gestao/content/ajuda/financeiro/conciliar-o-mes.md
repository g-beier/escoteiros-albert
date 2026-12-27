---
title: Importar e conciliar o extrato do mês
summary: Trazer o extrato OFX do banco e ligar cada linha ao lançamento, até o mês fechar com o saldo do banco.
module: financeiro
owner: Tesouraria (Editor ou Administrador do Financeiro)
execution: Uma vez por mês, por conta bancária, depois que o banco fecha o mês
updated: 2026-12-18
order: 4
---

## Objetivo

Conferir que tudo o que passou pela conta do banco está lançado no Gestão, e que o saldo calculado pelo Gestão é o
mesmo do extrato. Quando a tela diz **O período fecha com o extrato**, o mês daquela conta está conferido.

## O que precisa

- Acesso ao Financeiro como Editor ou Administrador.
- O extrato do mês em **OFX**. No site ou aplicativo do banco, procure “Exportar extrato” e escolha OFX (às vezes
  aparece como Money ou Quicken).
- Na primeira vez de cada conta: o saldo da conta no dia anterior ao primeiro extrato, para cadastrar em
  **Configurações › Contas** (saldo inicial e data).

## Passo a passo

### 1. Importar o extrato

1. Abra **Financeiro › Extrato › Importar**.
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

1. Em **Financeiro › Extrato › Conciliar**, a faixa do topo diz se o período fecha, quanto falta e o que está
   pendente. O mês aberto é o da linha mais antiga ainda sem vínculo; use ‹ › para trocar de mês.
2. **Sugestões**: pares com o mesmo valor no mesmo dia (ou até 3 dias de diferença). Aceite um a um, ou
   **Aceitar as do mesmo dia** de uma vez (o aviso traz **Desfazer**).
3. O que sobrar, nas duas colunas:
   - A linha do extrato tem lançamento? Marque a linha e o lançamento e clique em **Vincular** (as somas precisam
     bater; dá para ligar uma linha a vários lançamentos, ou o contrário).
   - A linha não tem lançamento? **Criar lançamento** abre o formulário já preenchido. Para muitas linhas de uma
     vez, marque-as e use **Criar lançamentos** (entram em Receitas ou Despesas, para recategorizar depois).
   - A linha não é um movimento de verdade (transferência entre contas próprias, estorno que se anula, linha
     repetida)? No **⋯** da linha, **Ignorar…**.
   - O lançamento não passa pelo banco (dinheiro, por exemplo)? No **⋯** dele, **Não passa pelo banco**.
4. Lançamentos **Sem conta (A definir)** podem ser vinculados a qualquer conta: ao vincular, passam para ela.

![Conciliação do mês, com a situação do período, as sugestões e o que sobrou em duas colunas.](imagens/extrato-conciliar.webp "1. Quanto falta para fechar. 2. Aceita os pares do mesmo dia. 3. Linha do extrato sem lançamento; use Criar lançamento.")

### 3. Fechar o mês

Quando não houver nada pendente, a faixa do topo mostra **O período fecha com o extrato**. Se ainda faltar algum
valor, as linhas abertas mostram de onde ele vem.

## Problemas comuns

| Situação                                           | O que fazer                                                                                     |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| “Ainda não dá para conferir o saldo deste período” | Falta o saldo inicial: cadastre-o em **Configurações › Contas**, ou importe o extrato anterior. |
| Importei o arquivo na conta errada                 | Em **Importar**, na lista **Importações recentes** da conta, use **Desfazer**.                  |
| Uma linha antiga “não veio neste arquivo”          | Acontece com extrato parcial. Deixe como está, ou marque para ignorá-la ao importar.            |
| Vinculei o par errado                              | Abra **Vinculados**, no fim da conciliação, e use **Desfazer**.                                 |
| Ignorei uma linha por engano                       | Abra **Ignoradas** e use **Reabrir**.                                                           |
