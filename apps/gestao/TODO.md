# TO DO

**Prioridades em 2026-12-18:** Ações (Indicadores, Origem e Plano de Grupo) e conferência anual do
Inventário. O Gestão já está no ar no Azure e o Financeiro está funcionando bem. O acompanhamento operacional
fica no [plano do Azure](../../.azure/deployment-plan.md).

## Doc 02 – Plano de Grupo (módulo Ações)

Caminho do Indaba: indicadores → avaliações → diagnóstico coletivo → metas (trienais) → ações
(anuais, o Ações de hoje). Referências: `~/Dev/gepack/docs` (PRODUCT, DOMAIN_MODEL, GLOSSARY,
`reference/indicators.csv`) e github.com/g-beier/planejamento-geas (`schema.sql`).

**Origem na lista de Ações.** Em `/acoes/lista`, oferecer agrupamento por origem ao lado de Mês,
Tipo e Responsável. Mostrar etiquetas na linha e usar o código nas origens de indicador. Uma ação com
várias origens aparece em cada grupo correspondente. Considerar indicadores, calendário e documentos
como o Doc 01 junto com a evolução de `task_origins`.

1. **Indicadores por grupo (CRUD)** — catálogo do gepack (116, áreas Valores … Crescimento,
   `merged_codes`, dados de apoio) vira a base global; cada grupo recebe a sua cópia editável
   (`group_indicators`: código, área, texto, ativo, origem catálogo|próprio), semeada como
   `seed_categories`. Editar, incluir, aposentar (nunca apagar se usado). `task_origins` passa a
   apontar para o indicador do grupo. Código dos próprios: `G` + 2 dígitos (`G01`, `G02`…, "do grupo";
   nunca colide com os 3 dígitos do catálogo; o check `^[0-9]{3}$` passa a aceitar os dois formatos).
2. **Ciclo do plano** — `group_plans` (triênio, ex. 2026–2028; etapas rascunho | avaliação |
   diagnóstico | metas | aprovado | encerrado). Os `task_plans` anuais pertencem ao ciclo. Seleção
   de indicadores do ciclo (≈15, máx. 30), herdada do ciclo anterior, com cópia do texto no momento
   da seleção para comparar ciclos pelo código. Tela `/acoes/plano-de-grupo`, etapas como abas.
   Aprovação: Administrador do plano = quem pode revisar as ações (Editor+ do Ações).
3. **Avaliações (quadro de discussão)** — como o Trello de hoje: uma coluna por indicador
   selecionado, posts dos adultos (SIM | PARCIAL | NÃO + texto) e comentários. Escotista pode marcar
   o post como "opinião colhida" (jovens/pais da seção X). Material de trabalho: pode ser
   arquivado (só leitura) enquanto o plano está em rascunho; ao consolidar e iniciar o plano,
   é apagado. Não entra no PDF nem na exportação.
4. **Diagnóstico coletivo** — por indicador: resposta do grupo (SIM | PARCIAL | NÃO) +
   "situação atual" (texto), decididos no Indaba; ao lado, as contagens dos posts e o diagnóstico
   do ciclo anterior como referência (nunca copiado). Modo condução para projetar na reunião.
5. **Metas (trienais)** — ligadas a um ou mais indicadores (N:N), normalmente os PARCIAL/NÃO:
   enunciado, critério de medição, valor-alvo + unidade de medida, responsável. Sem status
   durante o ciclo: só ao fim dos 3 anos, para o triênio que passou, atingida | não atingida.
6. **Rede indicador ↔ meta ↔ ação** — ação anual continua com origem = indicador(es)
   (`task_origins`), que referencia o indicador diretamente e, por ele, as metas associadas.
   Sem ligação explícita meta ↔ ação: deriva dos indicadores em comum. Telas: no indicador,
   diagnóstico + metas + ações do ano; na meta, indicadores e ações que os trabalham com o
   andamento das marcas; "Nova ação" a partir do indicador.
7. **Revisão anual e fechamento** — a cada ano: ações do ano seguinte a partir da rede. No fim do
   triênio: metas atingida | não atingida, nova avaliação e comparação com o diagnóstico anterior.
8. **Documento** — PDF "Documento 2 - Plano de Grupo" (`ReportDocument`): diagnóstico por área,
   metas e ações ligadas, sem avaliações individuais. CSV no contrato de `/importar` e no
   "Exportar tudo" (indicadores do grupo, ciclo, diagnóstico, metas; não as avaliações).

Regras de sempre: escrita por funções SQL auditadas (`group_plan_*`), RLS por grupo, papéis do
Ações (Colaborador posta e comenta; Editor seleciona indicadores, conduz diagnóstico e metas,
edita indicadores e aprova o plano); regras puras em `lib/tasks/group-plan.ts`; pgTAP + e2e; atualizar
`docs/acoes/modelo.md` ("Fora por ora") e CLAUDE.md.

## Conferência anual (módulo Inventário)

Entregar antes da contagem de 2027. O Editor abre a conferência e os Colaboradores registram divergências
de quantidade e condição, que viram ajustes. Manter o histórico anual, incluindo as contagens de 2024–2026.
A folha de conferência em PDF já existe. [Backlog do Inventário](docs/inventario/BACKLOG.md#passo-4--conferência-anual-antes-da-contagem-de-2027).

## Outras pendências

### POPs com assistente

Feito para o POP 01 (Inscrição de jovens, `/associados/inscricao`, 2026-12-17): andamento salvo em
`associate_enrollments`, frontmatter `wizard:` põe "Iniciar assistente" na página do POP. Próximos: POP 02 e 03,
cada um com o seu assistente quando o procedimento gravar algo no app (texto puro não precisa).

### Frequência (módulo Associados)

Substitui as planilhas "Controle de frequência dos jovens" e "… de adultos". Lançam e revisam os Editores do
Associados (DME, presidente, administrativo…); chefes não marcam. `/associados/frequencia/jovens|adultos`, ano no
seletor. Uma grade só para os dois: pessoas nas linhas (agrupadas em faixas coloridas), datas nas colunas, editada
como planilha (selecionar + tecla; menos botões possível).

**Feito (1ª versão, para validar):** tabelas `attendance_*` e funções auditadas, grade com teclado/seleção/lote,
barra da célula, sábado sem atividade por seção, lançamentos de adultos pelo calendário "Datas" (vários na mesma
data, rótulo inclinado), percentual dos adultos, revisão escolhida, pgTAP `attendance.test.sql`.

- **Marcas.** Jovens: `OK` (O/P), `F`, `FJ` (J), `?` averiguar, `–` não estava (não conta falta: antes da entrada,
  fora da seção, não era o público). Adultos: `SIM`, `NÃO`, `–`, em branco = a confirmar. `–` também quando não
  há marca e a pessoa não estava no grupo/seção (sem diferença do digitado). Célula vazia (sem marca, a confirmar):
  um ponto no centro, o lugar da marca na grade (tela e PDF).
- **Jovens.** Seções empilhadas (`?ocultar=` esconde), uma coluna por sábado do ano, abre no mês atual. Seção = a da
  data. Em transição o jovem aparece nas duas seções e pode ter marca nas duas (chave associado + seção + sábado).
  Depois da passagem, a linha na seção nova traz o histórico da anterior (borda na cor do ramo), editável. Sábado sem
  atividade: por seção (selecionar a coluna na faixa da seção → "Sem atividade"). Acampamento conta só o sábado.
- **Adultos.** Colunas = lançamentos (data + rótulo opcional), incluídos/tirados no calendário "Datas"; selecionar a
  coluna (clique na data) mostra rótulo, "Outro nesta data" e "Excluir" na barra. Linhas: escotistas por seção, os
  demais pela primeira área das Ações (`attendance_adult_areas`), senão "Outros adultos"; uma linha por pessoa.
  Percentual SIM / (SIM + NÃO) no ano, ao lado do nome.
- **Revisão.** Escolhida, nunca o padrão: "Marcar para revisar" na seleção (ponto no canto da célula); aviso
  "N para revisar" filtra (`?revisar=1`).
- **Importação.** `frequencia-jovens.csv` e `frequencia-adultos.csv` no `/importar`, "Dados atuais" e "Exportar
  tudo"; conversor `npm run attendance:csv` (Docs 12 e 45).
- **Configurações › Frequência.** Período de atividades dos jovens por ano (a grade mostra só os sábados do
  primeiro ao último; marcas fora ficam guardadas) e percentual dos adultos a destacar (abaixo dele, em vermelho).
- **Pendências no Início.** Sábados passados sem marca por seção (escotistas da seção e DME), lançamentos de adultos
  sem marca (DME) e jovens com 3 faltas seguidas ou 5 no ano (só contagens). Na grade, ícone de alerta ao lado do
  nome; no popover a DME dá OK e as faltas até ali deixam de contar.
- **PDFs** (Docs 12 e 45, "Relatórios" na tela, levam o ano e as seções ocultas): A4 paisagem, datas nas colunas.
  Jovens: uma parte por semestre e seção, totais OK/F/FJ/% do semestre, 2 linhas em branco. Mais de 30 sábados:
  continua. Adultos: como a tela, lançamentos nas linhas (por mês, dia e rótulo à esquerda), adultos nas colunas
  sob a faixa da seção/área, rótulos em maiúsculas, nome na horizontal se couber (senão na vertical) e o % do ano
  numa linha própria (vermelho abaixo do destaque); mais de 34
  adultos: continua.
- **Registro rápido dos jovens** (`/rapido/frequencia`, Editores do Associados): seção em abas, sábado com setas
  (abre no último), chamada com caixas (marcada = OK; vazia = F ao salvar, menos FJ/?/– já lançados), "Todos
  presentes", "Sem atividade". No celular, arrastar o nome também marca (direita OK, mais longe –; esquerda F,
  mais longe FJ); na tela grande, botões OK | F | FJ | – em cada linha. Grava só o que mudou. Sem sinal: a tela abre do cache (todas as seções do último
  sábado) e a chamada vai para a fila (`frequencia`, com `base` por célula: se a grade mudou, "Enviar por cima").

**Falta:**

1. **Registro rápido, o que falta:** adultos (por lançamento). Jovens já feito, com fila sem sinal.
2. "Copiar evento do Ações" no calendário "Datas" (ponto nos dias com evento).
3. Cor do ramo de cada célula conforme a vida escoteira (não prioritário).

Aguardando (não fazer ainda): contagem de presentes; Regra 173 (≤ 70% em 12
meses) fora: nada calculado nem sugerido para a vida escoteira.

A [previsão de presença](#previsão-de-presença-telas-comuns) usa os mesmos lançamentos dos adultos (linhas) e a
mesma grade, mas grava à parte: nada é copiado da previsão para a frequência.

### Previsão de presença (telas comuns)

Decidido em 2026-12-21. Substitui a previsão do Ações (`/acoes/presenca`, `task_attendance`, eventos com "Pedir
previsão de presença"), que só quem tem papel no Ações via e cujas linhas eram eventos.

- **Onde.** Tela comum `/presenca` (`app/(gestao)`), fora dos módulos, para todos os usuários. Entradas: card no
  Início e item no Registro rápido (`/rapido/presenca`).
- **O quê.** A mesma grade da Frequência dos adultos: linhas = lançamentos de `/associados/frequencia/adultos`
  (`attendance_sessions`), colunas = adultos por seção/área (`adultGrid`), marcas `SIM | NÃO | –` e em branco,
  percentual SIM / (SIM + NÃO). Grava numa tabela própria (`attendance_adult_forecasts`).
- **Quem.** Cada acesso ligado a um adulto (`memberships.associate_id`) responde a própria coluna, com qualquer
  papel (ou nenhum) nos módulos. Editor do Ações ou do Associados responde por todos. Sem vínculo: só vê.
- **Período.** Ano todo, seletor de ano como a Frequência, abre no mês atual. Lançamentos passados ficam só leitura
  para quem não é Editor.
- **Frequência real.** Separada: a previsão não sugere nem preenche marcas.

**Feito (2026-12-21, `feat/previsao-presenca`):** a previsão do Ações saiu (tela, matriz, campo "Pedir previsão de
presença" do evento, aviso no Início, PDF `presenca`, CSV `acoes-presenca` e coluna `presença` de `acoes-eventos`,
`task_attendance` e funções; change file `2026-12-21-1-previsao-presenca-sai-do-acoes.sql`); `/acoes/presenca`
redireciona para `/presenca`, que por enquanto é só um aviso "Em construção", com um card no Início.

**Falta:**

1. **Banco** (`schema.sql` + um change file novo): tabela
   `attendance_adult_forecasts` (PK sessão + associado, cascade com a sessão, leitura para membros do grupo, sem
   escrita direta); `attendance_forecast_set` (security definer: só o próprio adulto e data ≥ hoje em São Paulo,
   salvo Editor do Ações/Associados; auditoria `attendance.forecast_set` → módulo associados);
   `attendance_forecast_data(grupo, ano)` (security definer: sessões, previsões, adultos e áreas para quem não lê o
   Associados); chaves de erro novas; `db:types`; pgTAP `attendance_forecast.test.sql`.
2. **Dados e grade:** `lib/server/attendance-forecast.ts`; `adultGrid` com previsões, linha `editable` e coluna
   passada travada; `AttendanceGrid` com `editableRows`, `lockPast` e `onSet` (sem revisão, "a confirmar", "Datas"
   nem sábado sem atividade no modo previsão); testes vitest.
3. **Tela `/presenca`:** `GestaoHeader`, ano nas ações, busca e "Só a minha coluna"; aviso para quem não tem
   vínculo (o administrador do Associados liga em `/usuarios`); vazio aponta a Frequência.
4. **Início e Registro rápido:** card com os próximos lançamentos (~30 dias) sem a sua resposta;
   `/rapido/presenca` com SIM | NÃO | – por lançamento (Editor escolhe a pessoa). Fila sem sinal: depois.
5. **Documentação:** CLAUDE.md, `docs/associados/modelo.md`, `docs/acoes/modelo.md`; e2e
   `attendance-forecast.e2e.ts` (chefe com vínculo responde só a sua e só futura; Editor responde por todos; card,
   rápido e redirect).
