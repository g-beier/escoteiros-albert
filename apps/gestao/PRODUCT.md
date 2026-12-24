# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Aplicação web instalável (PWA): telas de escritório no computador e telas de registro rápido no celular, com fila
para quando não há sinal. Não há app nativo.

## Users

Voluntários do Grupo Escoteiro Albert Schweitzer (Porto Alegre/RS). Ninguém trabalha em tempo integral e não há
secretaria.

- **Diretoria** (Diretor-presidente; diretores Financeiro, Administrativo e de Métodos Educativos): no computador, à
  noite e nos fins de semana, fazem a tesouraria (lançamentos, conciliação, mensalidades, devedores), o cadastro de
  associados (funções, passagens, controle de documentos, vida escoteira) e a revisão do inventário.
- **Chefes (escotistas)**: no celular, durante as atividades, muitas vezes sem sinal, registram o que acontece (uma
  despesa, um material retirado, um jovem novo) pelo Registro rápido. Veem no Início os avisos dos jovens da própria
  seção (aniversários, promessas, transições de ramo, estrelas).

Cada módulo (Financeiro, Inventário, Associados) tem cinco níveis de acesso iguais: Sem acesso, Consulta, Colaborador,
Editor e Administrador. O que um Colaborador registra fica "para revisar" até um Editor revisar.

## Product Purpose

O Paxtu é o sistema institucional da UEB. O Gestão existe para as funções que o Paxtu não tem: tudo o que o GEAS
precisa para se administrar como associação, além do registro institucional. A ambição maior é formalizar a
associação, ajustando práticas e registros para um processo mais organizado e transparente. Hoje essa administração
vive em planilhas.

O sucesso tem três partes:

1. **Aposentar as planilhas.** Substituir os Docs 10, 13, 14 e 22 (associados), o Doc 31 (inventário) e a planilha
   financeira. Os relatórios impressos que a diretoria usa (PDF) saem do próprio app.
2. **Prestar contas.** Finanças transparentes: o Realizado é publicado no site institucional, há exportação contábil
   e conciliação com o extrato do banco (OFX).
3. **Proteger dados.** Os dados pessoais (contatos, documentos, saúde) ficam no Paxtu, o sistema oficial da UEB. O
   Gestão guarda só nomes, datas, vínculos e onde está cada dado. Pedidos de exclusão passam por uma quarentena de 60
   dias.

## Positioning

É uma ferramenta interna de um grupo escoteiro, feita no vocabulário e nos documentos que esse grupo já usa (ramos,
seções, patrulhas, promessa, estrelas de atividade, passagem, rubricas do orçamento, Lojinha). Junta registro no
campo, revisão pela diretoria e prestação de contas pública em um só lugar. Não é um ERP genérico nem um substituto
do Paxtu: complementa o Paxtu e nunca duplica o que ele já faz. Antes de construir uma função, pergunte se o Paxtu já
cobre aquilo. Se cobrir, o Gestão só aponta para onde o dado está.

## Operating Context

- Dois cenários de uso: a revisão no escritório (tabelas densas, filtros, ações em lote, importação de CSV,
  relatórios em PDF) e o registro no campo (telas de celular com campos grandes, funcionando sem sinal).
- Rituais do grupo: conferência anual do inventário em papel, com folha impressa; controle de mensalidades;
  prestação de contas; entrega de estrelas e cerimônias de passagem.
- A carga inicial vem dos CSVs convertidos das planilhas do grupo (`docs/importacao.md`).
- Login com Google para qualquer e-mail cadastrado por um administrador do módulo.
- Idioma: português do Brasil, com formatos brasileiros (R$ 1.234,56; dd/mm/aaaa).

## Capabilities and Constraints

- Módulos: Financeiro, Inventário e Associados, mais Início, Registro rápido, Importação e Usuários. O módulo Ações
  está em rascunho e não é prioridade.
- No ar no Azure desde dez. 2026, em `app.escoteirosalbert.com.br`, ainda com dados fictícios; dados reais em 2027.
- Todo dado do grupo é privado. Nenhuma página ou dado do grupo vai para cache compartilhado ou HTTP; o único cache
  no dispositivo são as telas de registro rápido.
- Fora por ora: papel de Secretaria, empréstimos de material, registro na UEB e integrações financeiras.

## Brand Commitments

- Nome: Grupo Escoteiro Albert Schweitzer (G.E. Albert Schweitzer), "Gestão" para o app interno.
- Segue o manual de marca do grupo, a mesma identidade do site `escoteirosalbert.com.br`. O site institucional é a
  referência de marca.
- Tom: direto e claro, em português do Brasil, escrito para voluntários e não para técnicos.

## Evidence on Hand

- As planilhas reais (Docs 10, 13, 14, 22 e 31) contêm dados pessoais de menores. Nunca devem ser copiadas, nem seus
  nomes, para o repositório, testes, exemplos ou mockups. Use nomes fictícios (por exemplo `lib/associates/doc10.fixture.ts`).
- Os modelos de relatório (Docs 10, 13, 14a, 14b, conferência do inventário) estão reproduzidos em PDF no app.
- Não há depoimentos, métricas de uso nem casos publicados. Não invente nenhum.

## Product Principles

1. **Complementar o Paxtu, não competir.** Cada função nova parte do uso real do GEAS e atende o que o Paxtu não
   atende. As funções futuras seguem o mesmo critério. Os dados pessoais ficam no Paxtu; o Gestão guarda só o
   necessário para administrar.
2. **Formalizar a associação.** O app é o meio de organizar práticas e registros: contas, cadastros e bens ficam
   registrados de forma que outra diretoria entenda sem treinamento e um associado possa conferir. Todo valor pode
   ser rastreado até o lançamento, a conciliação e o relatório público.
3. **Registrar é fácil, revisar é explícito.** Quem está no campo registra em segundos, mesmo sem sinal; a diretoria
   revisa depois. Nada se perde, e nada entra como definitivo sem revisão.
4. **Falar a língua do grupo.** Os termos, a ordem e os documentos são os do movimento escoteiro e da diretoria, não
   os de um software genérico.

## Accessibility & Inclusion

- Todo campo tem um rótulo visível; o placeholder nunca substitui o rótulo.
- Nas telas de celular, os campos têm alvos de toque de 44px e texto de 16px (no iOS, isso evita o zoom ao focar).
- Contraste verificado por teste automatizado em todos os pares de cores do tema.
- O app é usado por voluntários de várias idades e níveis de familiaridade com tecnologia.
