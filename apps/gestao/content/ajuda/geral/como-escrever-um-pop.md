---
title: Escrever ou atualizar um procedimento (POP)
summary: Como propor um procedimento novo ou corrigir um existente nesta lista.
module: geral
owner: Diretoria
updated: 2026-12-04
order: 99
---

## Objetivo

Manter num lugar só o passo a passo combinado para as tarefas do grupo, para que qualquer pessoa da equipe faça do
mesmo jeito e saiba onde consultar.

## Quando fazer

- Uma tarefa que se repete ainda não tem procedimento.
- O jeito de fazer mudou (tela nova, regra nova, outra pessoa responsável).
- Alguém seguiu o procedimento e algo não bateu.

## Passo a passo

1. Escreva o texto num documento ou mensagem seguindo o modelo: **Objetivo**, **Quando fazer**, **O que precisa**,
   **Passo a passo**, **Conferência** e **Problemas comuns**.
2. Use frases curtas, um passo por item, começando por um verbo ("Abra…", "Confira…", "Marque…").
3. Escreva o caminho na tela como aparece no app, em negrito: **Financeiro › Lançamentos › Movimentações**.
4. Não coloque dados pessoais (nomes de jovens, documentos, contatos) nem senhas nos exemplos.
5. Envie o texto à diretoria, que publica no app.

## Para quem publica

Cada procedimento é um arquivo Markdown em `apps/gestao/content/pops/`. Copie `_modelo.md` para essa pasta, dê um nome único
só com letras minúsculas, números e hífens (ele vira o endereço `/ajuda/pops/<nome>`), preencha o cabeçalho (`title`,
`code`, `summary`, `owner`, `execution`, `local`, `created`, `updated`, `approved`, `references`, `glossary`)
e o texto, que começa no primeiro passo: responsável, datas, aprovação, referências e siglas aparecem no topo da página
e não se repetem no texto. Atribua o número do POP no campo `code`. Os guias de cada módulo podem citar os POPs com um link, como
`[inscrição de jovens](../../pops/inscricao-de-jovens.md)`. Com `draft: true` o procedimento fica guardado sem
aparecer. Ele entra no app na próxima publicação.

## Conferência

O procedimento aparece em **menu da conta › Ajuda › Central de ajuda**, em **Procedimentos (POPs)**, com a data de revisão
atualizada.
