---
title: Cadastro e movimentação
summary: Referência dos campos do cadastro, das funções, das movimentações (passagem, correção, desligamento, reingresso, exclusão) e de quem pode fazer o quê.
module: associados
order: 11
---

## Campos do cadastro

| Campo                    | Preenchimento            | Significado                                                                                                                                                                                                                        |
| ------------------------ | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nome**                 | Obrigatório              | Nome completo, como no Paxtu.                                                                                                                                                                                                      |
| **Ramo, seção e equipe** | Ramo obrigatório         | Divisão da pessoa. Adulto tem só o ramo **Adulto**. Seção e equipe são opcionais. Na edição, mudar a divisão é uma correção e não entra no histórico.                                                                              |
| **Nascimento**           | Opcional                 | Base da idade, dos aniversários e dos avisos de transição de ramo.                                                                                                                                                                 |
| **Promessa**             | Opcional                 | Início da contagem da Vida escoteira. Sem ela, não há tempo de atividade nem estrelas.                                                                                                                                             |
| **Entrada no grupo**     | Opcional                 | Data da entrada no histórico. Em branco, a entrada fica com a data do cadastro.                                                                                                                                                    |
| **Registro**             | Padrão: **Provisório**   | **Provisório** enquanto o registro anual na UEB não está efetivado; vale 30 dias desde a entrada, como **Validade do registro** no Controle de dados. **Definitivo** quando efetivado. Mensalidades contam a partir do definitivo. |
| **Apelido**              | Até 8 letras             | Usado em referências curtas, como “Ver Manu” nos relatórios e os nomes curtos em Ações.                                                                                                                                            |
| **Familiares**           | Só no cadastro de jovens | Familiar, parentesco, **Responsável legal** e um único **Responsável financeiro**. Depois do cadastro, ficam em **Familiares** na ficha.                                                                                           |
| **Observações**          | Opcional                 | Texto livre.                                                                                                                                                                                                                       |

O Registro rápido no celular não pede registro, apelido nem familiares. O registro começa provisório; o apelido se completa depois, editando, e os familiares em **Familiares** na ficha.

## Funções de adultos

| Campo                                   | Significado                                                                                           |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Tipo**                                | **Escotista**, **Diretor**, **Honorífico**, **Colaborador**, **Contribuinte** ou **Comissão Fiscal**. |
| **Seção**                               | Obrigatória para escotista: é onde ele atua e conta no efetivo.                                       |
| **Cargo (opcional)**                    | Descrição do cargo, como Diretor Financeiro.                                                          |
| **Eleito (membro eleito da diretoria)** | Só para diretor.                                                                                      |
| **Início** e **Fim (opcional)**         | Período da função. **Encerrar função** informa o fim.                                                 |

Escotista, diretor e comissão fiscal contam como período de adulto na Vida escoteira. Um adulto com função ativa não pode ter o ramo trocado na edição.

## Movimentações

| Movimentação            | Onde                                                            | Histórico                     | Efeito                                                                                                                                                                                                                                                                    |
| ----------------------- | --------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Passagem**            | Ficha › **Mais ações**                                          | Registrada, com data          | Leva o jovem ao ramo seguinte (Lobinho → Escoteiro → Sênior → Pioneiro → Adulto). Data até hoje; só para quem está ativo. Troca o período da Vida escoteira e encerra a marca de transição iniciada.                                                                      |
| **Correção de divisão** | Ficha › **Editar**, ou **Alterar seção ou equipe** na lista     | Não registrada                | Corrige ramo, seção ou equipe.                                                                                                                                                                                                                                            |
| **Desligamento**        | Ficha › **Mais ações** › **Desligar**, ou **Desligar** na lista | Registrado, com data e motivo | Tira do efetivo a partir da data. Encerra o período vigente da Vida escoteira e a marca de transição. Os familiares que não acompanham outro jovem ativo saem junto. Os itens com **Remover no desligamento** passam a **A remover**. Pendências do Financeiro continuam. |
| **Reingresso**          | Ficha de um desligado › **Mais ações**                          | Registrado, com data e motivo | Volta ao efetivo na mesma divisão e abre um novo período.                                                                                                                                                                                                                 |
| **Exclusão**            | Ficha › **Mais ações** › **Excluir**                            | Fica na auditoria             | Veja [Excluir um cadastro](#excluir-um-cadastro).                                                                                                                                                                                                                         |

## Desligamento

**Motivos comuns** oferecidos no assistente: Mudou de cidade, Idade-limite, Desistiu, Foi para outro grupo. O campo aceita outro texto, com até 120 caracteres, e pode ficar em branco.

**Data**: não pode ser anterior à última entrada da pessoa.

**Quem sai junto**: o familiar que não é associado ativo e não acompanha outro jovem ativo do grupo.

**Passos do assistente**: Data e motivo, Financeiro (some quando quem desliga lê o Financeiro e não há pendência), Confirmar e Remover acessos.

| Situação no Controle de dados | Significado                                                                                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A remover**                 | Acesso que a pessoa tinha e ainda precisa ser tirado. Datado com o dia do desligamento. Gera aviso na ficha (**N acessos a remover**) e na lista (**N desligados com acessos a remover**). |
| **Removido**                  | Acesso tirado. Datado com o dia em que foi marcado. Desmarcar volta a **A remover**.                                                                                                       |

As instruções **Como remover** e o link **Abrir** de cada item são definidos em **Configurações › Itens**.

## Excluir um cadastro

A exclusão é para cadastro errado ou em duplicidade, não para quem saiu do grupo. Só exclui quem tem essa permissão, e o motivo é obrigatório, com até 200 caracteres.

- O cadastro some das telas na hora e fica 60 dias em quarentena. Até lá, pode ser restaurado em [**Configurações › Excluídos**](/associados/configuracoes/excluidos).
- Depois dos 60 dias, é apagado de vez, com funções, controle e Vida escoteira, e com os familiares que ficarem sem jovem.
- A exclusão é recusada quando a pessoa tem lançamentos ou dívidas no Financeiro ou está ligada a um acesso em **Usuários**.

## Quem pode fazer o quê

Cada pessoa tem as próprias permissões, ajustadas em **Usuários**.

| Ação                                                    | Permissão                      |
| ------------------------------------------------------- | ------------------------------ |
| Ver nome, ramo, seção, equipe e função                  | Ver a lista                    |
| Ver a ficha: datas, familiares, observações e histórico | Ver as fichas                  |
| Ver só os jovens das seções em que é escotista          | Ver a própria seção            |
| Cadastrar, editar, funções e familiares                 | Cadastrar e mudar              |
| Passagem, desligamento e reingresso                     | Movimentar                     |
| Inscrever jovem e efetivar o registro                   | Inscrever                      |
| Revisar cadastros, alterar seção ou equipe em lote      | Revisar cadastros              |
| Desligar várias pessoas de uma vez                      | Movimentar e Revisar cadastros |
| Marcar acessos como removidos                           | Marcar o Controle de dados     |
| Excluir e restaurar                                     | Excluir cadastros              |

O que grava quem não revisa cadastros já vale e fica **para revisar**.

Os guias de tarefa: [cadastrar](como-cadastrar-um-associado.md), [corrigir a divisão](como-corrigir-ramo-secao-ou-equipe.md), [registrar uma passagem](como-registrar-uma-passagem.md), [desligar](como-desligar-um-associado.md), [remover os acessos](como-remover-os-acessos-de-quem-saiu.md) e [reingressar](como-reingressar-um-associado.md).
