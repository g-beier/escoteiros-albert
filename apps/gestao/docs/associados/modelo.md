# Modelo e vocabulário do Associados

Termos usados na interface, no código e na documentação. Atualizado em 2026-11-19, com a primeira entrega na branch
`feat/associados-base` (migrations 040 e 041). Tabelas marcadas com *(proposto)* ainda não existem. Fases e o que
falta em `plano.md`.

O módulo **Associados** (`/associados`) é o dono do cadastro de pessoas do grupo, que antes estava em planilhas:

| Fonte | O que tem | Vira |
|---|---|---|
| Doc 10 – Lista simples de efetivo | Adultos e jovens por seção, com contagem; jovens com pais, responsáveis e familiares (`*` = outro parentesco; "Ver X" = irmão já listado) | Associados por ramo; responsáveis compartilhados entre irmãos |
| Doc 13 – Controle de idade dos jovens | Nascimento, idade, período de transição de ramo | Nascimento; idade calculada (transição: Fase 2) |
| Doc 14a – Datas de promessa | Data da promessa, por mês, de jovens e adultos | Data da promessa (aniversários: Fase 2) |
| Doc 22 – Controle de fluxo de dados pessoais | Por pessoa × coluna: onde o dado está e em que situação, com colunas agrupadas por diretoria; abas Escotistas, Diretores, Jovens e seus familiares, Integrações | Itens de controle, situações e a matriz `/associados/controle` |

O dado pessoal completo (documentos, CPF, endereço, telefone, e-mail, saúde) fica **só no Paxtu** (sistema da UEB). O
app guarda nomes, datas, vínculos e o controle de onde cada dado está, nunca o dado em si. O Paxtu exporta mal; a
importação dele fica para depois.

## Termos

| Termo | O que é | No banco |
|---|---|---|
| **Associado** | Pessoa registrada no grupo: jovem (Lobinho, Escoteiro, Sênior, Pioneiro) ou adulto. É a mesma linha que o Financeiro usa em mensalidades, isenções, rateios e devedores; o cadastro é feito aqui, e o Financeiro só lê. | `associates` (+ `birth_date`, `promise_date`, `joined_on`, `notes`); visão `associate_profile_rows` |
| **Para revisar** | Cadastro feito pelo registro rápido (`/rapido/associado`): o associado já existe, mas fica marcado até a Secretaria conferir e marcar como revisado (`/associados?revisao=para_revisar`). | `associates.review_status`, `associates_create_quick`, `associates_review` (049) |
| **Jovem** / **Adulto** | Tipo do associado, dado pelo ramo (`adulto` = adulto). A lista divide os associados só por ramo; os adultos se subdividem por **função**. | `associates.branch` |
| **Seção** / **Equipe** | Continuam existindo (o Financeiro filtra mensalidades por seção) e se configuram aqui, mas a lista não agrupa por elas. | `sections`, `patrols` |
| **Nascimento**, **Promessa**, **Entrada** | Datas do cadastro. Nenhuma pode ser futura; promessa e entrada não podem ser antes do nascimento. A promessa "formal" de adulto (feita em outro grupo) fica sem data. | `associates.birth_date`, `promise_date`, `joined_on` |
| **Período** / **Desligamento** / **Reingresso** | Entradas e saídas com data. `active` é derivado da última movimentação (trigger), seja ela lançada aqui, pela grade de mensalidades ou pela importação CSV. | `associate_movements` (de 022) |
| **Exclusão** | Para cadastro errado ou em duplicidade (quem saiu do grupo se desliga). Só o Editor, com motivo. O associado some de todas as telas na hora, com o que é dele (funções, movimentos, controle, vida escoteira, mensalidades), e fica 60 dias em **quarentena** (Configurações › Excluídos), quando ainda pode ser restaurado; depois, a manutenção diária o apaga de vez, com os responsáveis que ficarem sem jovem. Não exclui quem tem lançamento ou dívida no Financeiro (move-se antes para o associado certo) nem quem está ligado a um acesso. A importação avisa quando um nome novo bate com alguém em quarentena. | `associates.deletion_*`, `associates_request_deletion`, `associates_cancel_deletion`, `associates_quarantine`, `associates_purge_due` (018) |
| **Passagem** / **Correção da divisão** | Passagem: cerimônia que leva o jovem ao **ramo seguinte** (Lobinho → Escoteiro … Pioneiro → Adulto, que zera seção e equipe; promessa e tempo de atividade mantidos), com data e seção/equipe do novo ramo opcionais; fica no histórico (base da ficha e das estrelas de atividade). Não vale para adulto (052), desligado, nem para trocar seção ou equipe no mesmo ramo (055). Correção: na edição do cadastro, ramo, seção e equipe mudam sem histórico, só com auditoria (cadastro feito só com o ramo, ou errado); adulto com função ativa não sai do Adulto. Entrada, passagens e histórico aparecem só na ficha do associado. | `associate_moves`; `associates_update` com divisão (055) |
| **Efetivo** | Associados ativos hoje, contados por ramo e, nos adultos, por função. Calculado. | lista `/associados` |
| **Idade** | Anos completos, calculada do nascimento. | calculado |
| **Faixa do ramo** / **Transição** | Idades do POR: Filhote 5–7 (ramo que o grupo ainda não tem: atrás do interruptor `FILHOTES_ENABLED`; com ele, o Lobinho começa aos 7 e a transição Filhote → Lobinho tem aviso aos 6½ e crítico aos 7), Lobinho a partir de 6½, Escoteiro 10–14, Sênior 14–18, Pioneiro 18–22. Transições, contadas da data de nascimento: Lobinho → Escoteiro aviso "pensar na transição" aos 10 e crítico "já devia estar no Escoteiro" aos 11; Escoteiro → Sênior o mesmo aos 14 e 15; Sênior → Pioneiro aviso aos 17½ e passagem no aniversário de 18 (crítico a partir do dia seguinte); partida do Pioneiro (desligar ou passar a adulto) a qualquer momento entre 18 e 22, aviso aos 21½ e crítico aos 22. "Começamos a transição" (no Pioneiro, "partida programada") troca o aviso por "em transição"; o crítico vale até a passagem ou o desligamento, que apagam a marca. A ficha do jovem mostra o período ("jan. 2026 – jan. 2027", do aviso à idade-limite); o Início mostra a idade em anos e meses. | Regras em `TRANSITIONS` (`lib/associates/alerts.ts`); ramo `filhote` (051); marca `associates.transition_started_on`, `associates_set_transition` (050) |
| **Função** | O que o adulto faz: **escotista** (de uma seção, obrigatória: 052), **diretor**, **honorífico**, **colaborador**, **contribuinte** ou **comissão fiscal** (053, 054); o diretor pode ser marcado **eleito** (negrito no Doc 10), com cargo opcional (ex.: chefe de seção, presidente), início e fim; editável (`associates_update_function`). Pode acumular funções. O escotista conta no efetivo da seção (Configurações › Seções: jovens e escotistas). Só adulto ativo recebe função; o desligamento não encerra funções. A lista agrupa os adultos pelas funções vigentes, incluindo Comissão Fiscal, e mostra cada pessoa em todos os seus grupos. | `associate_functions`, visão `associate_function_rows` |
| **Responsável** | Pai, mãe ou outro familiar de um jovem (ex.: irmã que acompanha o grupo), que não é necessariamente associado. Só o nome: contatos ficam no Paxtu. Irmãos compartilham o mesmo cadastro. Se também é associado, aponta para ele (`associate_id`). | `relatives` |
| **Vínculo** | Jovem × responsável, com **parentesco** (mãe, pai, outro + descrição obrigatória), **responsável legal** e **responsável financeiro**. Só jovem tem responsável. Desvincular apaga o responsável só se ele ficar sem jovem e com as situações ainda no valor inicial. | `relative_links`, visão `relative_link_rows` (com `sibling_count`) |
| **Família** | Associados ligados pelos mesmos responsáveis (irmãos). Hoje aparece como "compartilhado com N irmão(s)". Nas listas (controle de dados e as próximas), o responsável que não é associado aparece uma vez só, sob o seu jovem "casa": aquele de quem é responsável legal,
depois de quem é mãe/pai, depois o primeiro da lista (`relativeHomes`, a mesma regra do "Ver" do Doc 10); o uso em cobrança é da Fase 7. | calculado |
| **Diretoria** | Área dona de um conjunto de itens: **Métodos Educativos**, **Administrativa**, **Financeira**, **Comunicação** (nesta ordem na matriz). Fixas. | enum `directorate` |
| **Público** | A quem um item se aplica: **Jovem** e **Adulto** (pelo ramo, independente de função) e **Responsável**. A matriz tem abas Jovens (jovens com os responsáveis abaixo) e Adultos. | enum `control_audience` |
| **Item de controle** | Uma coluna do Doc 22: **documento**, **sistema**, **canal** ou **etapa**, de uma diretoria, com posição (arrastar, também para outra diretoria: 066), validade em meses (opcional), **remover no desligamento**, e por público: se se aplica e o **valor inicial**. Mostra na célula a **situação**, um **ano** (ex.: Ano-base do registro) ou uma **data** (ex.: Validade do registro). Itens se desativam, nunca se apagam. | `control_items` (+ `value_kind`), `control_item_audiences` (`initial_status`) |
| **Valor inicial** | Situação gravada ao cadastrar um associado (tela ou importação) ou um responsável, para cada item ativo do público, com a data do dia. Mudar o valor inicial não altera o que já foi gravado. Responsável que já é associado ativo não ganha valor inicial. **Público segue o item e a pessoa** (016): tirar um público do item apaga as situações dele nesse item; acrescentar grava o valor inicial de quem está ativo nele; pessoa que muda de público (ramo ↔ adulto) perde as situações dos itens que não valem mais e ganha as dos novos. "A remover" nunca é apagado. | `control_statuses_init`, `control_statuses_drop_audience`, `control_statuses_init_audience`, trigger `associates_follow_audience` |
| **Situação** | Estado de um item para uma pessoa: **ok**, **pendente** (planilha: NÃO), **desatualizado** (DESAT./ANTIGA), **a verificar** (VER, TEM?), **convidado** (CONV.), **não se aplica** (XXX, selo N/A), **a remover** e **removido** (DESAT. de canal). Com data, validade, ano (itens de ano) e observação. Efetiva: ok vencido (validade passada ou ano anterior ao atual) vira desatualizado. Sem linha = **sem registro** (conta como pendência). | `control_statuses` (de associado **ou** de responsável), visão `control_status_rows` |
| **Pendência** | Sem registro, pendente, desatualizado, a verificar ou a remover, num item que se aplica. "Só pendências" filtra a matriz; o bloco do jovem conta também os responsáveis dele. | calculado |
| **A remover** | Aberto por toda saída que deixa o associado inativo, nos itens removíveis com situação ok/desatualizado/a verificar/convidado. Vale também para os responsáveis do jovem que não estejam ligados a outro jovem ativo nem sejam associados ativos. A diretoria fecha como removido. | trigger em `associate_movements` |
| **Registro (UEB)** | Número no Paxtu, ano-base e validade. Hoje: os itens Ano-base e Validade do registro, preenchidos à mão. Depois: calculados dos rateios (Fase 6). | *(proposto)* `associate_registrations` |
| **Gestão**, **ATV**, **PPF** | Mandato da diretoria; acordo de trabalho voluntário (experiência 1–4 meses, até o fim da gestão ou prazo); plano pessoal de formação (revisão 1–2×/ano e ao mudar a função). Hoje ATV e PPF são itens de controle comuns (PPF com validade de 12 meses). | *(proposto, Fase 4)* `board_terms` |

## Papéis

Administrador do grupo vale em todos os módulos. Papel por módulo em `memberships.associates_role`:

| Papel | Pode |
|---|---|
| **Administrador** (do grupo) | Tudo, mais usuários. |
| **Secretaria** (`manager`) | Cadastra e edita associados, passagens, funções, responsáveis, seções, itens e todas as situações. |
| **Tesouraria** (papel do Financeiro) | O mesmo que a Secretaria, durante a transição (`can_manage_associates` = secretaria ou `can_edit_group`). |
| **Consulta** (`viewer`) | Vê tudo, sem editar. |
| **Diretoria**, **Chefe** | *(proposto)* Diretoria edita só as colunas das suas diretorias (`memberships.directorates`); Chefe vê a sua seção. |

LGPD: o app não guarda documentos, contatos nem saúde; o que tem de pessoal são nomes, datas de nascimento (de menores) e
vínculos familiares. Consequência: o app não emite recibo nem cobrança com dados do responsável.

## Integrações com o Financeiro

1. **Cadastro único** (feito): associados, seções e importação CSV saíram do Financeiro;
   `/financeiro/configuracoes/associados` redireciona para `/associados`.
2. **Períodos → Mensalidades** (feito em parte): `active` vem das movimentações; a grade já não cobra meses fora do grupo.
3. **Taxa de registro** *(Fase 6)*: rateio na rubrica de registro com o associado = pago no ano-base; na rubrica de
   repasse = repassado à UEB; validade sugerida (12 meses) e conferida à mão. Sem valor previsto nem desconto (Paxtu).
4. **Responsável financeiro** *(Fase 7)*: mostrar em mensalidades e devedores, agrupar irmãos, sugerir rateio.
5. **Desligamento** *(Fase 7)*: avisar de mensalidade em aberto, dívida ou registro pendente.

## Inscrição de jovens (POP 01)

Assistente em `/associados/inscricao` ao lado do "Novo associado" (que segue para adultos e correções). Dois fluxos:
**inscrição** (provisório, definitivo direto, transferência, retorno; visitante só orienta e não grava nada) e
**efetivação** (provisório → definitivo). Os passos antes do cadastro ficam na tela; "Gravar a inscrição" cria (ou
reingressa) o associado com familiares e abre `associate_enrollments` (uma aberta por associado e fluxo; `checks`
= `{item: {at, by, note}}`, prazos da ficha médica, acolhida, aprovação da Diretoria). Cada item assinalado grava na
hora (`enrollment_check`, auditado); itens ligados ao Controle de dados (Paxtu, ficha de associação, termo, ficha
médica, integração) gravam a situação só quando quem conduz é Editor do Associados (o Controle é do Editor; o
Colaborador vê quem pode). Concluir uma inscrição provisória abre a efetivação, que segue as pendências até o
definitivo (`enrollment_make_definitive`; renovar o registro no Financeiro antes, senão a validade fica vazia).
Catálogo de passos, falas e itens puro em `lib/associates/enrollment.ts`. Sem "para revisar" na inscrição: o
associado criado por Colaborador já entra para revisar, e cada item fica com quem e quando.

Vagas por seção (`SECTION_CAPACITY`): filhote 10, lobinho 24, escoteiro e sênior 32, pioneiro sem limite; jovens
ativos contam (provisórios inclusive). Seção lotada pede autorização da Diretoria, anotada na inscrição;
Configurações › Seções mostra "18/24".

## Fora do escopo por enquanto

- Importação do Paxtu; dados pessoais; recibos e cobrança com dados do responsável; progressão e especialidades;
  eventos e inscrições (candidato ao módulo Ações).

## Vida escoteira (004)

Tempo de atividade e estrelas de atividade de cada pessoa (substitui a planilha de linha do tempo).

| Termo | Significado | No banco |
|---|---|---|
| **Período** | Tempo em atividade num ramo (jovem) ou como escotista, diretor ou membro da comissão fiscal (`adulto`; honoríficos e outras funções não contam), com início, fim (vazio = vigente) e, se foi em outro grupo, o nome dele. Intervalo [início, fim): na passagem um termina e o outro começa no mesmo dia. Lacuna = tempo sem período. Sem sobreposição. Origem: à mão, automático, sugestão do cadastro ou planilha. | `associate_life_periods`; `life_period_save`, `life_period_delete`, `life_periods_add`, `life_period_switch` |
| **Acompanhamento automático** | Só o período vigente segue o cadastro: passagem fecha e abre no ramo novo (Pioneiro → Adulto só com função de escotista, diretor ou membro da comissão fiscal), desligamento fecha, entrada e reingresso abrem, função de escotista, diretor ou membro da comissão fiscal abre o de adulto e o fim da última o fecha. Evento com data anterior a outro período não muda nada: o passado é lançado à mão. O que ficou diferente aparece no perfil para ajustar (`lifeMismatch`). | triggers `life_follow_*`, `life_expected_branch` |
| **Sugestão do cadastro** | Períodos montados com entradas, saídas, passagens e funções, para a parte ainda sem registro (antes do primeiro período). | `suggestPeriods`, `missingSuggestions` |
| **Contagem** | Começa na promessa (antes dela não conta; sem promessa, nada conta) e para nas lacunas. | `lib/associates/scout-life.ts` |
| **Estrela de atividade** | A estrela N cai na promessa + N anos, empurrada pela soma das lacunas. Ramo: o de mais dias nesses 12 meses de atividade, sem janeiro e fevereiro (férias); corrigível. | `starDates`, `starBranch`; correção em `associate_stars.branch` (`life_star_set_branch`) |
| **Entrega** | "Certificado entregue" numa estrela quita as anteriores. Aviso 15 dias antes, que fica até a entrega: perfil, linha do tempo, visão do grupo e Início. | `associate_stars.delivered_on` (`life_star_deliver`) |
| **Período não contabilizado** | Tempo no grupo que não conta (POR, Regra 173, II b e c): frequência de até 70% nos doze meses, licença acima de 60 dias (as mais curtas contam), suspensão disciplinar ou outro motivo com observação. Fica por cima dos períodos, que não mudam; a contagem o desconta como lacuna e a barra o mostra listrado. Sem sobreposição. | `associate_life_exclusions` (005); `life_exclusion_save`, `life_exclusion_delete` |
| **Evento do histórico** | Fato com data e descrição, mostrado na linha do tempo junto com promessa, entradas, passagens, períodos e estrelas. | `associate_life_events` (`life_event_save`, `life_event_delete`) |
| **Anotações de histórico** | Texto livre, sem data, para recuperar informações perdidas. | `associates.life_notes` (`life_notes_set`) |

Telas: barra no perfil (cores, anos, estrelas e o controle); `/associados/[id]/vida-escoteira` (resumo, avisos, linha do
tempo vertical por ano, períodos, estrelas, anotações); `/associados/vida-escoteira` (uma faixa por pessoa num eixo de
anos comum, filtros a entregar, com lacunas, sem período); relatório PDF Doc 14b "Vida escoteira" (promessa, estrelas por ramo,
total, "Possui lacunas - ver detalhes"). Quem edita: Editor do Associados (Diretoria de Métodos Educativos).

## Frequência e previsão de presença

Substitui as planilhas de controle de frequência dos jovens (Doc 12) e dos adultos (Doc 45). A **frequência**
(`/associados/frequencia/jovens|adultos`) registra quem esteve; só os Editores do Associados lançam, e quem lê o módulo
consulta. A **previsão** (`/presenca`, tela comum) registra quem pretende ir; cada adulto responde por si.

| Termo | O que é | No banco |
|---|---|---|
| **Marca dos jovens** | `OK`, `F` (falta), `FJ` (falta justificada), `?` (averiguar) e `–` (não estava: não conta falta), por jovem, seção e sábado. Em transição, o jovem aparece nas duas seções; depois da passagem, a linha da seção nova traz o histórico da anterior. | `attendance_youth_marks` |
| **Sábado sem atividade** | Por seção; não entra nos totais. | `attendance_section_off` |
| **Lançamento** | Uma linha da grade dos adultos: data e rótulo opcional, em maiúsculas. Pode haver vários na mesma data. | `attendance_sessions` |
| **Marca dos adultos** | `SIM`, `NÃO` ou `–`; em branco = a confirmar. Aceita observação (até 500 caracteres). | `attendance_adult_marks` |
| **Evento vinculado** | Lançamento criado de um evento do Ações, em "Eventos". Segue a data do evento; enquanto ela está a definir, a linha mostra "Data a definir" e não aceita marca nem resposta. | `attendance_sessions.event_id`, `attendance_session_link`, trigger `attendance_event_sync` |
| **Previsão** | `SIM`, `NÃO` ou `–` (não se aplica), com observação, por lançamento e adulto; em branco = sem resposta. O `–` é marcado à mão, conta como resposta (sem pendência) e fica fora de "vão" e "não vão". Nada passa da previsão para a frequência, nem o contrário. | `attendance_adult_forecasts`, `attendance_forecast_set` |
| **Para revisar (frequência)** | Marcado à mão na seleção; o padrão é revisado. | `attendance_review_set` |
| **Para revisar (previsão)** | Quando a data do lançamento muda, cada resposta é mantida e fica para revisar. Responder de novo, igual ou diferente, retira o aviso. | `date_revision`, trigger `attendance_session_date_changed` |

Grades:
- **Jovens:** pessoas nas linhas, por seção; sábados do período de atividades nas colunas. Cada seção recolhe na própria
  faixa, e o aparelho lembra. "Total no ano" à direita.
- **Adultos:** lançamentos nas linhas; adultos nas colunas, sob a faixa da seção (escotistas) ou da primeira área do
  Ações (os demais), na ordem das áreas e dos membros. O percentual SIM / (SIM + NÃO) fica sob o nome, em vermelho
  abaixo do destaque configurado, e "Presentes" à direita, por lançamento.
- **Previsão:** a grade dos adultos, sem percentual e sem "Outros adultos": quem não tem seção nem área não tem coluna
  nem recebe a pendência.

**Mudar a data** de um lançamento dos adultos: clique direito (no celular, toque longo) na data ou no rótulo, ou o botão da
barra com a linha selecionada. Só na frequência; a previsão acompanha. As marcas, as observações e as respostas são do lançamento e
vão junto; as respostas ficam para revisar. O avulso é do Editor do Associados. No vinculado muda o evento do Ações, com a
mesma duração, por quem pode alterar o evento; com partes, datas alternativas ou troca de ano, só em "Editar evento…".

No celular, a barra da célula fica embaixo da grade e não desloca as linhas; tocar numa célula seleciona só ela (arrastar
o dedo rola a grade).

Quem responde à previsão: o adulto ligado ao acesso (`memberships.associate_id`), com qualquer papel; Administradores do
Ações ou do Associados respondem por todos, também em lançamentos passados. Todos os usuários do grupo consultam. O
Início avisa das atividades dos próximos 30 dias sem resposta; no celular, `/rapido/presenca` mostra uma por linha.

Alertas da frequência no Início: sábados passados sem marca, lançamentos de adultos a confirmar e jovens com 3 faltas
seguidas ou 5 no ano. O OK dado na grade faz as faltas até ali deixarem de contar.

## Plano de formação de adultos (Doc 19)

`/associados/formacao`, no lugar da planilha Doc 19. Visão macro: o detalhe individual continua no PPF de cada adulto.

- **Retrato atual** (sem ano): APF e observação (`training_profiles`), situação por linha/ramo (`training_lines`:
  nível concluído e curso feito acima dele, "nível PRE - curso INT") e necessidades (`training_needs`: um nível ou um
  curso em texto; realizada = riscada). Trocas ficam só no histórico de alterações. Aparecem os adultos ativos com
  função vigente de escotista ou dirigente e quem for incluído à mão (tem `training_profiles`).
- **Curso** = evento das Ações de um órgão de cursos (`task_organizers.courses`; "Cursos" já nasce assim), sem mais
  nada a marcar no evento; `training_courses` guarda só o valor por pessoa. As
  pessoas são as do acompanhamento do evento; a situação de cada uma (`training_participations`: previsto, inscrito,
  realizado, não realizado com motivo) e o custeio não dependem de `task_people`, regravada a cada edição. Também aceita quem escolheu o curso numa necessidade. Sem
  registro = previsto. Quem saiu da lista já com realizado ou não realizado continua. Curso com realizado não é excluído.
- **Níveis**: escotista (por ramo) e dirigente têm Preliminar, Intermediário e Avançado; formador de adultos tem ECF
  (Encontro de Capacitação de Formadores), CNGA-1 e CNGA-2; programa educativo tem CNGPE-1 e CNGPE-2. A escolha é em
  duas partes: o nível e, só em Intermediário e Avançado, a linha/ramo (`LEVEL_STEPS`). O Preliminar a
  concluir é um só para todas as linhas (`line` nula na necessidade). A ordem das necessidades é a escolhida no
  diálogo do adulto (`training_needs.position`), nunca recalculada.
- **Previsão**: não tem cadastro próprio. A necessidade guarda o mês (`training_needs.month`) e os cursos que a atendem
  (`training_need_events`, em ordem); o passo é deduzido (`planRows`): vários cursos em aberto = escolher, até o fim das
  inscrições (ou o início) do primeiro; um = o curso, com Inscrito e Realizado (`training_participations`); nenhum =
  concluir o nível, se o curso já consta na situação, ou escolher um curso. Com curso, o mês da necessidade não é o do
  curso: é desde quando acompanhar (`followFrom`; no máximo o mês do prazo; sem ele, 30 dias antes do fim das inscrições,
  ou do início do curso). A linha tem os dois: `month` (o do curso, que agrupa a Previsão) e `from` (a partir de quando
  aparece no mês das Ações, até o fim do curso). Previsto com as inscrições encerradas = sem marca.
- O "Plano de formação" no mês das Ações e no PDF do mês (última linha do grupo do DME, a área com a diretoria de
  Métodos Educativos; por tipo, nas ações contínuas) mostra as mesmas linhas (`training_board`, também para
  quem só lê as Ações, sem valores, custeio nem motivos); o que não foi marcado segue nos meses seguintes. Os OKs da ação
  do evento (informar, inscrever, preparar) são outro registro e não mudam estas caixas.
- Aviso a conferir: curso escolhido sem acompanhamento em Ações ou com a pessoa fora da lista; "Está certo assim" grava
  `reviewed`. Escolher um curso nunca inclui a pessoa no evento.
- A situação é editada numa trilha por linha/ramo (`StepTrack`, paradas em `trackSteps`): início, curso e nível de cada
  etapa; o ECF é uma parada só. Curso feito com o nível anterior por concluir deixa esse nível em aberto na trilha.
  Bolinhas (as de nível, maiores) com uma barra só entre o curso e o nível da mesma etapa, pintadas até a parada atual na
  cor do ramo e com contorno escuro: cheia = cumprida, vazia = falta, a atual como um rádio marcado; a sigla da etapa
  aparece uma vez só, sob o curso e o nível dela.
- Marcar realizado não muda a situação nem as necessidades; "Atualizar formação…" abre a ficha do plano. O curso de um
  nível não conclui o nível. Gravar a ficha confere a versão (`p_version`): se o plano mudou depois de aberta, é recusado.
- Avisos de APF: mais de 4 assessorandos, APF sem o Preliminar ou sem nível superior na linha (em escotista,
  de qualquer ramo), adulto sem APF. O mínimo
  anual de cursos e a triangulação não são controlados.
- Investimento: valor × custeados, por curso, com a frequência do ano anterior frente ao percentual das
  Configurações › Frequência. Previsão: nada vai para o Financeiro.
- Leem todos com leitura do Associados; o Editor grava.
- Sem CSV: fora da importação e da exportação completa.

## Relatórios em PDF

Os documentos do grupo (Doc 10, 13, 14, 22…) saem em PDF pelo botão **Relatórios** da lista de associados
(diálogo), com um layout comum: A4
retrato, fonte Outfit, cabeçalho (rosto do Albert Schweitzer, UEB/Região RS, nome do grupo, logo da WOSM e o título
entre duas linhas roxas) e rodapé ("Documento N - Título" e "Atualizado em: mês/aa", data da emissão) em toda página.
Cores (tons em `packages/ui/src/lib/fill-colors.ts`): Filhote laranja, Lobinho amarelo, Escoteiro verde, Sênior grená, Pioneiro
vermelho, Diretor eleito azul forte, Diretor nomeado azul, Comissão fiscal azul claro, Honorífico lilás, outros adultos
areia; o escotista leva a cor do ramo da sua seção. As telas mostram a mesma cor numa barra à esquerda do nome;
familiares não têm cor, porque podem ser de jovens de vários ramos. No Doc 14a, diretoria e comissão fiscal têm um azul só;
no Doc 14b, todo adulto que conta é azul e os demais levam a cor da função; no Doc 19, formador e programa usam a de
outros adultos. Disponíveis: **Doc 10 – Lista simples de efetivo**, **Doc 13 – Controle de idade dos jovens** (por seção, inclusive
as vazias, do mais novo ao mais velho: nascimento, idade em anos e meses e período de transição, em negrito quando já
vigente) e **Doc 14a – Datas de promessa** (por mês da promessa, por dia,
ano e nome, data curta "17/1/26" e cor do ramo ou função; na página seguinte, "Sem promessa": ativos sem data
registrada, para conferir).

Do controle de dados (também pelo botão **Relatórios** da tela Controle de dados, só com estes dois, que leva as
diretorias ocultas na tela): **Doc 22 – Controle de dados** (A4 paisagem, a matriz inteira dos ativos: parte Jovens e
responsáveis, por seção, cada jovem com os responsáveis logo abaixo; parte Adultos, por função (escotista, diretor, comissão fiscal,
outras, sem função); nome do item girado no cabeçalho, repetido em toda página; família não se parte; última linha =
OK / a quem se aplica) e **Relatório de pendências** (A4 retrato, as mesmas partes e grupos, só quem tem pendência,
uma linha por pendência com o item, a situação e uma célula OK em branco para marcar à mão quando resolvida, linha grossa entre um associado (com os seus responsáveis) e o seguinte; o jovem em dia aparece quando um responsável tem pendência; no fim de cada
parte, os desligados com itens "a remover"). Pendência = pendente, desatualizado, a verificar, a remover ou sem
registro, como a contagem da tela.

Doc 10, regras:
- Parte 1, por seção (ramos na ordem, depois nome): escotistas da seção × jovens com registro definitivo e provisório
  (campo **Registro** do cadastro; novos começam provisórios). Depois: total de escotistas, Diretoria (eleitos em
  negrito), totalização, total básico (adultos escotistas/diretores + jovens), Outros (todo adulto que não é escotista
  nem diretor: honorífico, colaborador, contribuinte, sem função; Comissão Fiscal em negrito), total com registro
  definitivo e total no Paxtu (item "Dados individuais no Paxtu" OK).
- Parte 2, por seção: cada jovem com os responsáveis. Fundo azul = responsável que é associado ativo; `*` = não é
  responsável legal daquele jovem (qualquer parentesco); sob cada jovem, os responsáveis legais vêm primeiro, depois mãe/pai, depois "outro" (a mesma ordem na ficha e no
  controle de dados). O responsável aparece completo sob o jovem "casa" (vínculo de responsável legal, depois
  mãe/pai, depois o primeiro do relatório) e, nos outros, "Ver <apelido ou primeiro nome>"; célula mesclada quando
  todos os responsáveis do jovem apontam para o mesmo jovem.
- Vermelho = cadastro para revisar (registro rápido). Toda lista tem linhas vazias e uma coluna em branco para
  conferir à mão; nenhum bloco se parte entre páginas (só uma seção maior que uma página quebra entre jovens).
