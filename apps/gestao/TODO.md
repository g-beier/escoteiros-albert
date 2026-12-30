# TO DO

**Prioridades em 2026-12-18:** Ações (Indicadores, Origem e Plano de Grupo) e conferência anual do
Inventário. O Gestão já está no ar no Azure e o Financeiro está funcionando bem. O corte para os dados reais
(etapa 5) e as verificações operacionais que faltam (etapa 4) ficam no
[plano do Azure](../../.azure/deployment-plan.md#7-execution-checklist).

## Doc 02 – Plano de Grupo (módulo Ações)

Caminho do Indaba: indicadores → avaliações → diagnóstico coletivo → metas (trienais) → ações
(anuais, o Ações de hoje). Referências: `~/Dev/gepack/docs` (PRODUCT, DOMAIN_MODEL, GLOSSARY,
`reference/indicators.csv`) e github.com/g-beier/planejamento-geas (`schema.sql`).

**Origem na lista de Ações.** Em `/acoes/lista`, oferecer agrupamento por origem ao lado de Mês,
Tipo e Responsável. Mostrar etiquetas na linha e usar o código nas origens de indicador. Uma ação com
várias origens aparece em cada grupo correspondente. Considerar indicadores, calendário e documentos
como o Doc 01 junto com a evolução de `task_origins`.

**Feito** (`/acoes/plano-de-grupo`, `docs/acoes/modelo.md`): indicadores por grupo, um plano por ano com metas trienais
(prazo e forma de verificação por meta, resultados registrados), diagnóstico, ações do ano por indicador, correção do
plano aprovado com permissão própria, versões com comparação (aba Alterações) e CSV.

Falta:

1. **Avaliações (quadro de discussão)** — como o Trello de hoje: uma coluna por indicador
   selecionado, posts dos adultos (SIM | PARCIAL | NÃO + texto) e comentários. Escotista pode marcar
   o post como "opinião colhida" (jovens/pais da seção X). Material de trabalho: pode ser
   arquivado (só leitura) enquanto o plano está em rascunho; ao consolidar e iniciar o plano,
   é apagado. Não entra no PDF nem na exportação.
2. **Condução no Indaba** — ao lado da resposta do grupo, as contagens dos posts e as respostas
   por seção. Modo para projetar na reunião.
3. **Rede** — andamento das ações no cartão do indicador.
4. **Revisão anual** — comparar o diagnóstico e as metas com os do plano do ano anterior.
5. **Documento** — PDF "Documento 2 - Plano de Grupo" (`ReportDocument`): diagnóstico por área,
   metas e ações ligadas, sem avaliações individuais.

Regras de sempre: escrita por funções SQL auditadas (`group_plan_*`), RLS por grupo, papéis do
Ações (Colaborador posta e comenta; Editor seleciona indicadores, conduz diagnóstico e metas,
edita indicadores e aprova o plano); regras puras em `lib/tasks/group-plan.ts`; pgTAP + e2e; atualizar
`docs/acoes/modelo.md` ("Fora por ora") e CLAUDE.md.

## Conferência anual (módulo Inventário)

Entregar antes da contagem de 2027. O Editor abre a conferência e os Colaboradores registram divergências
de quantidade e condição, que viram ajustes. Manter o histórico anual, incluindo as contagens de 2024–2026.
A folha de conferência em PDF já existe. [Backlog do Inventário](docs/inventario/BACKLOG.md#passo-4--conferência-anual-antes-da-contagem-de-2027).

## Fechamento mensal para o contador (módulo Financeiro)

Desenho decidido em 2026-12-28; nada implementado além dos anexos (tipo, rateio, 3 MB). Fica atrás de `ATTACHMENTS_ENABLED`.

- **Tela**: os 8 campos do portal do contador, na ordem dele, por mês (data do lançamento). Cada campo fica Pendente,
  Pronto ou Dispensado (motivo opcional).
- **Dos anexos** (`entry_attachments.kind`): salários e adiantamentos; pagamentos; demais documentos, com os recibos
  emitidos pelo app só para quem tem `recibos:ver` (sem ela, a tela avisa que faltam).
- **Arquivos do mês** (tabela nova, sem lançamento): contratos; extrato bancário, um por conta; extrato de investimentos.
- **Gerados pelo app**: fluxo de caixa (já existe em `/financeiro/exportar/fluxo`) e relatório de estoque (novo; guardar o
  arquivo gerado, porque a posição muda depois).
- **Pendência**: despesa sem anexo próprio nem comum. Receita, transferência entre contas e nota emitida pelo grupo não contam.
- **Download**: um ZIP por campo e "Baixar tudo" (uma pasta por campo, com `indice.csv` e `sem-documento.csv`), gerado em
  fluxo, sem guardar. Avisar quantos arquivos são novos desde o último download. Registrar no histórico.
- **Permissão** (proposta): `financeiro:baixar-anexos`, que ninguém recebe sozinho; anexar e dispensar com
  `financeiro:revisar-lancamentos`.

Antes de ligar os anexos: refazer a seção de anexos sobre a lista do layout novo do rateio (há um `git stash` guardado).

## Outras pendências

### POPs com assistente

Feito para o POP 01 (Inscrição de jovens, `/associados/inscricao`, 2026-12-17): andamento salvo em
`associate_enrollments`, frontmatter `wizard:` põe "Iniciar assistente" na página do POP. Próximos: POP 02 e 03,
cada um com o seu assistente quando o procedimento gravar algo no app (texto puro não precisa).

### Frequência e previsão de presença

Já em uso: regras e vocabulário em
[Frequência e previsão de presença](docs/associados/modelo.md#frequência-e-previsão-de-presença). Falta:

1. **Exportar tudo:** respostas da previsão, vínculos com eventos do Ações e lançamentos sem data (hoje ficam fora do
   CSV; `lib/import/coverage.ts`).
2. **Previsão no Registro rápido:** fila sem sinal (`/rapido/presenca` só responde com conexão).
3. **Frequência dos adultos no Registro rápido**, por lançamento. A dos jovens já existe, com fila sem sinal.
4. Cor do ramo de cada célula conforme a vida escoteira (não prioritário).

Fora: Regra 173 (≤ 70% em 12 meses). Nada é calculado nem sugerido para a vida escoteira.
