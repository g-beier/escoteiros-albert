# Modelo e vocabulário de Ações

O módulo **Ações** (`/acoes`; no código e no banco, `tasks`) substitui o **Doc 04 – Programa de Grupo**, a planilha em
que o grupo acompanha o ano: os eventos e as preparações por semana (aba *Datas*), as ações contínuas marcadas OK/NÃO
mês a mês, as ações sem data fixa feitas em cada seção, a previsão de presença dos adultos, a reserva de espaços da
sede e os temas do ano. A versão de 2027 da planilha passou a ter **páginas mensais**: cada ação é um cartão com
responsável, data e indicador, e o acompanhamento dos meses anteriores é levado para as páginas seguintes. A tela
principal do módulo é essa página do mês.

Banco: `db/migrations/031_acoes_papel.sql` (papel), `032_acoes.sql` (modelo e funções), `033_indicadores.sql`
(catálogo), `034_importacao_acoes.sql` (CSV). Regras puras em `lib/tasks/`; dados em `lib/server/tasks/`.

## Termos

| Termo | O que é | No banco |
|---|---|---|
| **Programa de Grupo** (plano) | O ano: título, situação (rascunho, em execução, encerrado) e o mês em que o acompanhamento começa, que pode ser no ano anterior (**transição**: novembro/26 para o plano de 2027). | `task_plans` |
| **Temas do mês** | Seção de serviço e tema de cada mês (aba Temas). | `task_plan_months` |
| **Órgão** | Linha da linha do tempo: GEAS, Diretoria, comunidade e entorno, Distrito, Região, Cursos, Nacional, Mundial, Datas especiais. "De fora" = eventos de outros órgãos, com inscrição (só se acompanha quando há inscritos). **Antecedência** da preparação: 2 meses nos do grupo, 4 nos de fora, ajustável. **Datas comemorativas**: nunca tachadas. | `task_organizers` (`lead_months`, `commemorative`) |
| **Área** | Quem responde além das pessoas: diretorias, Presidente, Diretoria, chefias e uma área por seção (os escotistas ativos da seção são membros dela). A **sigla** é o nome curto da planilha (DME, DF). | `task_areas`, `task_area_members` |
| **Evento** | Atividade com data (ou período): do grupo ou de outro órgão; nome curto para a linha do tempo, seções (cor), supersábado, prazo de inscrição, se pede previsão de presença. | `task_events` |
| **Ação** | O que fazer: tipo, o que é, responsáveis, data, origem e como é acompanhada. | `tasks` |
| **Tipo** | Bloco da página do mês: evento, preparação, inscrição (os três ligados a um evento), contínua, sem data fixa, pontual. | `task_kind` |
| **Acompanhamento** | Cada ação combina **quando** (as colunas: **mensal** = cada mês do início até a data; **todo mês do ano** = contínua, os meses que não se aplicam ficam "-----"; **por semestre** = 1º (até julho) e/ou 2º (a partir de agosto), seja "a cada ciclo de programa", "semestralmente" ou "primeiro semestre"; **uma vez**) com **por** (as linhas: **grupo**, **seção** (+ a linha do grupo/Diretoria) ou **pessoa** = nominal, as pessoas acompanhadas, que não precisam ser os responsáveis: na inscrição num curso responde a DME e as linhas são os voluntários). O texto da coluna DATA é só rótulo. | `tasks.cadence`, `unit`, `group_line`, `semesters`, `task_sections`, `task_people` |
| **Prazo** | na data, **até** a data ("Até ABRIL") ou **no mês** (ação do mês: qualquer dia daquele mês). | `tasks.due_kind` |
| **Marca** | Uma célula da grade: OK, NÃO, "-----" (não se aplica) ou a data feita, com observação. A tela mostra só o que foi preenchido ("04.4", "OK"); clicar abre o editor. | `task_checks` (período × seção/pessoa) |
| **Responsáveis** | Adultos (pelo apelido) e áreas, vários por ação: "Presidente, DME e chefias". | `task_responsibles` |
| **Origem** | De onde vem a ação: indicadores do *Façamos um Plano de Grupo* ("(069-070-071)"), "(calendário)" ou outro documento ("Doc01"). | `task_origins`, `planning_indicators` |
| **Previsão de presença** | SIM, NÃO, PARCIAL ou um código curto (curso, "SÁB") de cada adulto num evento. | `task_attendance` |
| **Espaço** e **reserva** | Espaços da sede ("pedir" = depende de quem cede); reserva por dia e horário, pedido até um Editor confirmar, sem sobreposição. | `task_spaces`, `task_space_bookings` |
| **Avisos** | No Início: atrasadas, mês passado sem marca, inscrições fechando, presença a responder e os próximos prazos; cada um escolhe o escopo (minhas, minha área, todas) e a janela. | `task_alert_prefs` |

**Minhas ações** = as em que o adulto ligado ao acesso (`memberships.associate_id`, ligado em `/usuarios`) responde,
diretamente ou por uma área dele (`task_is_mine`).

**Página do mês** (`lib/tasks/monthly.ts`, `lib/tasks/periods.ts`): cada ação é um cartão com a **grade** (colunas =
períodos já começados até o mês; linhas = grupo, seções na cor do ramo, ou pessoas; uma linha só vira a lista mês ×
marca × observação da planilha). A ação aparece no mês M entre o início e o mês da data (mensal); a partir do primeiro
mês que se aplica (contínua); do início de cada período até o mês em que todas as linhas ficaram feitas (semestre e
única; sem marca depois do período/prazo, a célula fica **atrasada** e a ação continua aparecendo). OK numa ação
única ou semestral grava a data de hoje se ninguém informou outra.

**Linha do tempo**: o que já passou fica tachado (menos datas comemorativas), e o nome do mês também quando ele
terminou. Eventos com ações ligadas que têm indicador ganham `*`, `**`… e a faixa **Ações do mês**, no rodapé, lista
essas referências e as ações do mês.

**Indicadores**: o catálogo do gepack unificou alguns códigos (070 e 071 entraram no 069); os antigos ficam como
apelidos (`merged_into`), para a origem guardar o código como a planilha escreve.

## Papéis

Os mesmos cinco níveis dos outros módulos, em `memberships.tasks_role`:

| Papel | Pode |
|---|---|
| Consulta | Ver tudo (página do mês, linha do tempo, eventos, presença, espaços, PDFs). |
| Colaborador | Criar ações e eventos; editar os que criou ou em que responde; marcar o acompanhamento das ações em que ele ou uma área dele responde; responder a própria presença; pedir reservas. |
| Editor | Tudo: marcar por qualquer um, confirmar reservas, plano, áreas, órgãos, espaços e importação. |
| Administrador | Também gerencia os usuários do módulo. |

## Telas

| Rota | O quê |
|---|---|
| `/acoes/mes/[aaaa-mm]` | Página do mês (padrão: o mês atual dentro do plano). Por tipo ou por responsável; "Só as minhas"; Relatórios. |
| `/acoes/lista` | Todas as ações, por mês, tipo ou responsável, com busca e situação. `/acoes/[id]`: o ano inteiro de uma ação. |
| `/acoes/linha-do-tempo` | Gantt próprio: sábados × órgãos, preparação tracejada antes do evento, `!` no fim das inscrições. |
| `/acoes/eventos` | Do grupo · Outros órgãos · Inscrições. |
| `/acoes/presenca` | Matriz evento × adulto (escotistas por seção, Diretoria). |
| `/acoes/espacos` | Reserva de espaços do mês. |
| `/acoes/configuracoes/plano\|areas\|orgaos\|espacos` | Configurações (Editor altera). |
| `/acoes/relatorios/mes\|programa\|continuas\|presenca` | PDFs (Documento 4). |

## Fora por ora

- Plano completo do gepack: avaliações individuais SIM/PARCIAL/NÃO, diagnóstico consolidado e metas. As ações já
  pertencem a um plano anual e a origem já usa os códigos dos indicadores.
- Acompanhamento (OK/NÃO) por CSV; notificações por e-mail ou push; busca global de ações.
