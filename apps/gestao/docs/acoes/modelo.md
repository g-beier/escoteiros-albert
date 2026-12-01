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
| **Órgão** | Linha da linha do tempo: GEAS, Diretoria, comunidade e entorno, Distrito, Região, Cursos, Nacional, Mundial, Datas especiais. "De fora" = eventos de outros órgãos, com inscrição. | `task_organizers` |
| **Área** | Quem responde além das pessoas: diretorias, Presidente, Diretoria, chefias e uma área por seção (os escotistas ativos da seção são membros dela). A **sigla** é o nome curto da planilha (DME, DF). | `task_areas`, `task_area_members` |
| **Evento** | Atividade com data (ou período): do grupo ou de outro órgão; nome curto para a linha do tempo, seções (cor), supersábado, prazo de inscrição, se pede previsão de presença. | `task_events` |
| **Ação** | O que fazer: tipo, o que é, responsáveis, data, origem e como é acompanhada. | `tasks` |
| **Tipo** | Bloco da página do mês: evento, preparação, inscrição (os três ligados a um evento), contínua, sem data fixa, pontual. | `task_kind` |
| **Acompanhamento** (cadência) | **mensal** (uma linha por mês do início até a data), **nos meses** (contínua: os meses marcados), **por seção** (sem data fixa: a data em que cada seção fez), **uma vez** (pontual). O tipo sugere; o cadastro troca. | `task_cadence` |
| **Marca** | OK, NÃO ou "—" (não se aplica), data feita e observação de um mês, de uma seção ou única. | `task_checks` |
| **Responsáveis** | Adultos (pelo apelido) e áreas, vários por ação: "Presidente, DME e chefias". | `task_responsibles` |
| **Origem** | De onde vem a ação: indicadores do *Façamos um Plano de Grupo* ("(069-070-071)"), "(calendário)" ou outro documento ("Doc01"). | `task_origins`, `planning_indicators` |
| **Previsão de presença** | SIM, NÃO, PARCIAL ou um código curto (curso, "SÁB") de cada adulto num evento. | `task_attendance` |
| **Espaço** e **reserva** | Espaços da sede ("pedir" = depende de quem cede); reserva por dia e horário, pedido até um Editor confirmar, sem sobreposição. | `task_spaces`, `task_space_bookings` |
| **Avisos** | No Início: atrasadas, mês passado sem marca, inscrições fechando, presença a responder e os próximos prazos; cada um escolhe o escopo (minhas, minha área, todas) e a janela. | `task_alert_prefs` |

**Minhas ações** = as em que o adulto ligado ao acesso (`memberships.associate_id`, ligado em `/usuarios`) responde,
diretamente ou por uma área dele (`task_is_mine`).

**Página do mês** (`lib/tasks/monthly.ts`, `lib/tasks/periods.ts`): a ação aparece no mês M se M está entre o início e o
mês da data (mensal); a partir do primeiro mês marcado (contínua); do início até o mês em que ficou feita (por seção e
única; sem marca depois do prazo, continua aparecendo, **atrasada**). As linhas dos meses anteriores ficam em tom claro.
OK numa ação única ou por seção grava a data de hoje se ninguém informou outra.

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
