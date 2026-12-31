# Ações e Plano de Grupo: um ano só, do Indaba ao Indaba

> Plano combinado em 30/12/2026. As cinco etapas foram implementadas no mesmo dia; falta o teste em uso da etapa 5 e o deploy. O que existe hoje está em [modelo.md](modelo.md).

## Andamento

- [x] **Etapa 1:** ano único, trava após a aprovação e comparação de todas as ações
- [x] **Etapa 2:** origens, indicadores à vista e cancelar
- [x] **Etapa 3:** duplicar evento
- [x] **Etapa 4:** comentários e sininho
- [x] **Etapa 5:** balanço, encerramento e montagem do ano seguinte

Cada etapa inclui a exportação e a importação dos seus dados e a revisão das permissões. A ordem começa pela base, porque
as outras usam a situação do ano e das ações.

## Contexto

O módulo cresceu em duas metades: Programa de Grupo (Doc 04, `task_plans`) e Plano de Grupo (Doc 02, `group_plans`), ligadas só pelo número do ano e cada uma com a sua situação. Faltam também saídas para o que muda no percurso: não dá para cancelar, adiar, duplicar nem conversar sobre uma ação, e a origem mistura códigos, "calendário", "outros" e "Outros".

No plano de 2027 são 232 ações: 127 vêm de indicador, 63 do calendário, 21 do Doc01 ou "outros" e 21 não têm origem.

## O processo combinado

| Quando          | O que acontece                                                       | No app                                                                |
| --------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Antes do Indaba | Voluntários respondem aos indicadores                                | **Fora do app.** Entra só o rascunho do diagnóstico                   |
| Indaba (nov.)   | Ajusta e fecha o diagnóstico; define metas e ações                   | Ano novo em **rascunho**, ao lado do balanço do ano que termina       |
| Aprovação       | O ano passa a valer                                                  | Guarda a versão que serve de base; daí em diante toda mudança aparece |
| Durante o ano   | Responsáveis marcam e comentam; a coordenação ajusta, cancela e cria | Alterações mostram antes e depois, sem pedir motivo                   |
| Fim do ano      | Balanço: decidir o que ficou aberto                                  | Só então o ano é **encerrado** e trava                                |

**Regras fixadas**

- **Origem = motivação da ação.** Indicadores ajudam a interpretar e ajustar sem perder a meta de vista. As outras (Calendário, Doc01 = folha de trabalho do Indaba, novas) dizem de onde ela surgiu.
- Ação e meta continuam se encontrando pelo indicador, sem ligação direta.
- Evento sem acompanhamento e sem responsável é normal. O responsável fica na ação de acompanhamento.
- Conferência mensal da preparação continua: mês passado vazio é pendência (marca-se NÃO ou "-----").
- Os quatro tipos continuam com os nomes de hoje.
- "Coordenação" = quem tem `acoes:editar-acoes` (ações) ou `acoes:editar-eventos` (eventos). Nenhum papel novo.

## Decisões e motivos

| Decisão                                                 | Motivo                                                                                 |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Respostas dos voluntários ficam fora do app             | Já funcionam em outra ferramenta; no app entra o diagnóstico, em rascunho até o Indaba |
| Programa e Plano viram um ano só                        | Para o grupo é um ano só; duas situações separadas podem se contradizer                |
| A comparação cobre todas as ações do ano                | As que surgem fora dos indicadores também são ajustadas no percurso                    |
| Mudança sem pedir motivo                                | O antes e o depois bastam; o porquê cabe nos comentários                               |
| Depois da aprovação, só a coordenação cria e muda ações | O que foi combinado no Indaba não muda sem que a coordenação veja                      |
| Tipos de ação sem mudança                               | São ambíguos, mas o que importa é a estrutura não ficar descolada entre eles           |
| Reunião mensal = 12 eventos duplicados                  | Usa o que já existe, em vez de um recurso novo de repetição, e aparece no Calendário   |
| Mudar de mês é editar o prazo; Alterações registra      | Simplicidade: sem fluxo nem contagem de adiamentos                                     |
| Eventos de fora: conferência mensal mantida             | É preciso avisar as seções a tempo e depois tratar as inscrições                       |

## Etapa 1: ano único

**Banco**

- `task_plans` passa a ser o ano, com uma situação: `rascunho`, `aprovado`, `encerrado` (`em_execucao` vira `aprovado`).
- `group_plan_indicators`, `group_plan_goals` e `group_plan_versions` passam a apontar para `task_plans`; `group_plans` sai. A migração casa pelo ano, cria o ano que faltar e usa `aprovado` se um dos dois já estava aprovado ou em execução.
- Aprovar um ano sem indicadores passa a ser permitido, com aviso (anos importados só do Doc 04).
- `group_plan_snapshot` inclui **todas** as ações e os eventos do ano, sem nomes de pessoas. A migração guarda a versão "Todas as ações do ano" nos anos aprovados. Versões antigas só têm ações com indicador e são comparadas só nelas, para não surgirem 105 falsas "entradas".
- **Trava:** com o ano aprovado, criar, editar e excluir exige a permissão da coordenação, em `task_save`, `task_event_save`, `task_for_edit`, `task_event_for_edit` e nas funções de cor, "a definir" e exclusão. Em rascunho, vale a regra atual. Encerrado: nada muda, nem marcas.

**App**

- `lib/tasks/access.ts` espelha a trava; "Novo" some para quem não pode criar.
- `lib/tasks/group-plan-diff.ts` ganha eventos e ações sem indicador; a aba Alterações ganha o filtro "Só do Plano de Grupo".
- Aprovar, reabrir e encerrar ficam num lugar só, e Configurações › Plano do ano mostra a mesma situação.

## Etapa 2: origens, indicadores à vista e cancelar

- **Origens:** sem tela própria. `task_origins` fica com o indicador ou um nome digitado, e os nomes em uso voltam como sugestão. Migração: "calendário" vira Calendário, "outros" some e "Doc01 C185" vira Doc01, com "C185" na observação.
- **Indicadores à vista:** a janela de acompanhamento e a página da ação mostram pergunta, diagnóstico e metas de cada indicador, sem nada para abrir. No Acompanhamento, a pergunta fica sob o título da ação.
- **Cancelar:** a ação sai das pendências e dos avisos e continua nas listas, no Plano e no PDF como "Cancelada". Observação opcional. Pode ser desfeito. O evento usa o "Cancelado" que já existe.
- **Mudar de mês ou de data:** é só editar. Alterações compara a versão aprovada com a de agora; não há contagem nem registro de adiamentos. "Deixar para o próximo ano" foi retirado em 30/12/2026: sem criar a ação do ano seguinte, era só outro nome para cancelar.
- **Lista com papel claro:** serve para achar e organizar. Clicar na ação abre `TrackingDialog`, como no Plano; a página da ação fica no menu ⋯.

## Etapa 3: duplicar evento

- "Duplicar…" no menu do evento: uma ou várias cópias, com as datas de cada uma ou "todo mês", conferidas antes de salvar. Dia desconhecido fica "a definir".
- Copia órgão, responsáveis, seções, origem e acompanhamento (com a mesma antecedência). Não copia marcas, comentários, tema, inscrição, link nem observação.
- Tudo é gravado numa transação só, por função SQL auditada, com o formulário de evento atual como base.
- Com isso a Reunião de Diretoria vira 12 eventos no Calendário. A ação contínua "Reuniões de diretoria" é excluída à mão depois de criá-los, não pela migração.

## Etapa 4: comentários e sininho

- **Conversa** em ações e eventos: lista por data, com respostas em um nível. O evento e a ação de acompanhamento dele dividem a mesma conversa.
- Comenta quem vê as Ações. O autor edita (aparece "editado") e apaga; a coordenação também apaga. Ano encerrado: só leitura.
- **Menção** com @ a quem tem acesso às Ações. **Marca** com o número de comentários nas listas e nos cartões.
- **Sininho** ao lado do avatar (`HeaderPanel`): menções, respostas e comentários nas minhas ações, com lido e não lido. A contagem é buscada depois que a página abre, sem pesar nela, e cabe em 320px. O Início ganha o aviso equivalente em `lib/tasks/alerts.ts`.
- Sem e-mail. Autor excluído do cadastro: o comentário fica sem nome.

## Etapa 5: balanço e ano seguinte (antes do Indaba de novembro de 2027)

- **Balanço** por indicador: ações feitas, não feitas e canceladas; o que foi ajustado (a comparação de versões filtrada); diagnóstico anterior ao lado do novo.
- **Encerrar** abre a lista do que está aberto: levar para o próximo ano, cancelar ou dar por não feita. Encerra só com tudo decidido.
- **Montar o ano seguinte:** além das metas em aberto (já existe), escolher rotinas, ações não feitas ou canceladas e eventos de todo ano, estes com a data a definir. Cada cópia guarda de qual ação veio.

**Como ficou**

- **Balanço** é a terceira aba do Plano de Grupo; **Encerrar o ano…** e **Trazer de AAAA…** ficam no menu ⋯.
- "Dar por não feita" não é uma situação nova: grava NÃO nas caixas vazias (`task_checks_settle`), sem tocar no que já foi
  marcado. Assim há um lugar só para saber o que aconteceu.
- Em aberto = alguma caixa do ano sem resposta, também nos meses que ainda não chegaram (`lib/tasks/year-end.ts`). A
  Server Action recusa encerrar enquanto houver alguma.
- Trazer (`task_year_carry`) guarda em `continues_id` de qual ação ou evento a cópia veio, e não repete o que já veio.
  O que já existe no ano novo com o mesmo nome só é ligado.

## Exportação e importação (parte da entrega de cada etapa)

Nenhuma etapa está pronta sem a ida e volta dos seus dados: exportar tudo, importar num banco vazio e obter o mesmo. `lib/import/coverage.ts` já obriga cada tabela nova a declarar se vai no ZIP.

| Etapa | Arquivo                                                         | O que muda                                                                                                                                     |
| ----- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `acoes-plano.csv`                                               | Situação única do ano. `em execução` de arquivos antigos é lido como aprovado                                                                  |
| 1     | `plano-de-grupo.csv`, `plano-metas.csv`, `plano-resultados.csv` | Passam a gravar no ano; a situação repetida em arquivo antigo é aceita, e divergência vira aviso na prévia                                     |
| 1     | `plano-versoes.csv` (novo)                                      | As versões, hoje fora do ZIP. Sem elas se perde o ajuste no percurso. O conteúdo vai em JSON, com os ids que o ZIP já preserva                 |
| 2     | `acoes.csv`                                                     | Coluna origem usa a lista; nome novo é oferecido para criar na prévia. Colunas para cancelada, observação e ação de onde veio                  |
| 3     | `acoes-eventos.csv`                                             | Nada novo: cada cópia é um evento comum. Conferir que cópias com o mesmo nome não se confundem na reimportação                                 |
| 4     | `acoes-comentarios.csv` (novo)                                  | Texto, data, "editado", resposta a qual e autor pelo cadastro de associados. Autor sem associado ligado fica sem nome. Menções seguem no texto |
| 5     | `acoes.csv`, `acoes-eventos.csv`                                | De qual ação ou evento do ano anterior veio                                                                                                    |

- **Fora do ZIP, com motivo registrado:** lido e não lido do sininho, por ser de cada usuário.
- **Dados pessoais:** comentário é texto livre e pode citar jovens. O aviso da exportação precisa dizer isso.
- **Importar respeita a trava:** em ano aprovado, exige a permissão da coordenação; em ano encerrado, só restaurando num banco vazio.
- **Conversor do Doc 04** (`scripts/tasks/planilha-para-csv.ts`): escreve as origens pelo nome e deixa de emitir "outros".
- Manter `docs/importacao.md` (`npm run import:doc`), os modelos para baixar e a Ajuda.

## Permissões revistas

Nenhuma permissão nova. Muda o que valem com o ano aprovado:

| Permissão                             | Rascunho                         | Aprovado                                               | Encerrado             |
| ------------------------------------- | -------------------------------- | ------------------------------------------------------ | --------------------- |
| `acoes:ver`                           | Vê; comenta                      | Vê; comenta                                            | Só vê                 |
| `acoes:marcar-minhas`, `marcar-todas` | Marca                            | Marca                                                  | Nada                  |
| `acoes:criar`                         | Cria e muda as suas              | **Nada**                                               | Nada                  |
| `acoes:editar-acoes`                  | Cria e muda qualquer ação        | O mesmo; cancela e apaga comentário de ação            | Nada                  |
| `acoes:editar-eventos`                | Cria e muda qualquer evento      | O mesmo; duplica, cancela e apaga comentário de evento | Nada                  |
| `acoes:planejar`                      | Diagnóstico, metas, plano do ano | Só plano do ano (meses, supersábados, locais)          | Nada                  |
| `acoes:corrigir-plano-de-grupo`       | –                                | Indicadores, diagnóstico e metas                       | Nada                  |
| `acoes:revisar-acoes`                 | Aprova o ano; revisa             | Reabre e encerra; revisa                               | Desfaz o encerramento |
| `acoes:configurar`                    | Áreas e órgãos                   | O mesmo                                                | O mesmo               |

**Consequências a tratar**

- **Chefe de seção** e **Secretaria (DA)** têm só `acoes:criar`: no ano aprovado passam a marcar e comentar. Os textos em `lib/permission-labels.ts` precisam dizer isso, e a tela, a quem pedir a mudança.
- **Presidência** aprova e corrige o Plano, mas não edita ações nem eventos. Proposta: incluir `editar-acoes` e `editar-eventos` no modelo.
- **Mudar um modelo não muda ninguém:** ele só preenche a lista de cada pessoa. Ao aplicar, listar quem perde a criação ou precisa das duas permissões, e ajustar em `/usuarios`.
- **Outras telas criam eventos com `acoes:criar`:** a data de evento na Frequência e o curso na previsão de formação. No ano aprovado passam a exigir `editar-eventos`; sem ela vale a saída que já existe (data avulsa, curso sem evento).
- A fila offline pode trazer marcas de um ano já encerrado: recusar com mensagem clara, sem perder o que foi escrito.
- Conferir a mesma regra nos três lugares: SQL, `lib/tasks/access.ts` e botões da tela. Atualizar `docs/permissoes.md`, a Ajuda "O que cada permissão permite" e os modelos em `seed_permission_presets`.

## Arquivos principais

- `apps/gestao/db/init/schema.sql` e um `db/changes/` idempotente por etapa; depois `npm run db:types`
- `apps/gestao/lib/tasks/`: `access.ts`, `group-plan.ts`, `group-plan-diff.ts`, `model.ts`, `labels.ts`, `periods.ts` (situação da ação), `alerts.ts`
- `apps/gestao/lib/server/tasks/`: `context.ts`, `group-plan.ts`, `tasks.ts`, `catalog.ts`, `home.ts`
- `apps/gestao/app/(acoes)/acoes/`: `actions.ts`, `lista`, `plano-de-grupo`, `configuracoes`
- `apps/gestao/components/tasks/`: `tracking-dialog.tsx`, `task-dialog.tsx`, `event-dialog.tsx`, `group-plan/`
- `apps/gestao/lib/import/`: `contract.ts`, `coverage.ts`, `export.ts`, `plan-tasks.ts`, `plan-group-plan.ts`; `lib/server/import.ts`
- `apps/gestao/lib/permissions.ts`, `permission-labels.ts`; `lib/server/associates/attendance.ts`; previsão de formação
- `docs/acoes/modelo.md`, `docs/permissoes.md`, `docs/importacao.md`, Ajuda e `.claude/rules/acoes.md` a cada etapa

## Entrega e riscos

- Uma etapa por vez, com commits próprios e teste em uso antes da seguinte.
- **A etapa 1 é a mais arriscada:** troca a tabela do Plano. Backup do banco local antes, e migração testada numa cópia. O app antigo não funciona com o banco novo, então em produção o deploy e a mudança precisam de uma janela combinada. Lá já estão os dados reais do grupo: ensaiar os arquivos de `db/changes/` antes e anotar a hora do ponto de restauração.
- O CSV exportado antes da etapa 1 precisa continuar entrando depois dela: guardar um ZIP antigo fictício como teste.

## Verificação

- **Migração:** aplicar duas vezes na cópia do banco e conferir 2027: 232 ações, 19 indicadores, 37 metas, 2 versões mais a nova, e nenhuma alteração falsa.
- **pgTAP:** trava por situação e permissão, cancelar, duplicar, comentários e RLS entre grupos.
- **Vitest:** diferença de versões, situação da ação, permissões, origens e leitura de CSV antigo e novo.
- **Ida e volta:** `npm run export:check` em cada etapa, com linhas em todas as tabelas novas.
- **Permissões:** a tabela acima vira caso de teste, em SQL e em TS, para cada situação do ano; no navegador, entrar como quem só cria e como coordenação.
- **Playwright:** aprovar e ser barrado sem permissão, mudar o mês e ver em Alterações, criar 12 reuniões, comentar com menção e ver no sininho, encerrar com balanço.
- Em cada etapa: `tsc`, `eslint`, suítes completas e telas conferidas em 1440px e 390px.
