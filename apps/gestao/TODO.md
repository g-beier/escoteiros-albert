# TO DO

**Agora (2026-12-31):** testar em uso a branch `feat/attachment-kinds` e entregá-la. A produção já tem os **dados reais**:
antes do deploy, ensaiar os 15 arquivos de `db/changes/` de 29 e 30/12 num banco descartável com o schema da `main`,
combinar a janela e anotar a hora do ponto de restauração.

**Depois, sem data:** todas as frentes abaixo. As verificações operacionais que faltam estão no
[plano do Azure](../../.azure/deployment-plan.md#7-execution-checklist); as do Financeiro e a exportação contábil, no
[BACKLOG](BACKLOG.md); as outras do Inventário, no [backlog do Inventário](docs/inventario/BACKLOG.md).

## Doc 02 – Plano de Grupo (módulo Ações)

Caminho do Indaba: indicadores → avaliações → diagnóstico coletivo → metas (trienais) → ações
(anuais, o Ações de hoje). Referências: `~/Dev/gepack/docs` (PRODUCT, DOMAIN_MODEL, GLOSSARY,
`reference/indicators.csv`) e github.com/g-beier/planejamento-geas (`schema.sql`).

**Origem na lista de Ações.** Em `/acoes/lista`, oferecer agrupamento por origem ao lado de Mês,
Tipo e Responsável. Mostrar etiquetas na linha e usar o código nas origens de indicador. Uma ação com
várias origens aparece em cada grupo correspondente. Considerar indicadores, calendário e documentos
como o Doc 01 junto com a evolução de `task_origins`.

**Feito** (`/acoes/plano-de-grupo`, `docs/acoes/modelo.md`): indicadores por grupo, um plano por ano com metas trienais
(todas para o ano + 2, com forma de verificação), diagnóstico, ações do ano por indicador com o andamento e o acompanhamento em janela, correção do
plano aprovado com permissão própria, versões com comparação (aba Alterações), PDF do Documento 2 e CSV.

**Feito também** (30/12/2026): ano único, origens por nome, cancelar, duplicar evento, comentários com sininho, balanço e
ano seguinte. Plano e decisões: [docs/acoes/plano-ano-unico.md](docs/acoes/plano-ano-unico.md). Falta o deploy, com os
arquivos de `db/changes/` de 29 a 31/12 na mesma janela.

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
`associate_enrollments`, frontmatter `wizard:` põe "Iniciar assistente" na página do POP. Feito também para o POP 03
(Inscrição de voluntários, `/associados/voluntarios`, 2026-12-31, em `volunteer_admissions`). Próximo: POP 02, quando o
procedimento gravar algo no app (texto puro não precisa).

### Frequência e previsão de presença

Já em uso: regras e vocabulário em
[Frequência e previsão de presença](docs/associados/modelo.md#frequência-e-previsão-de-presença). Falta:

1. **Previsão no Registro rápido:** fila sem sinal (`/rapido/presenca` só responde com conexão).
2. **Frequência dos adultos no Registro rápido**, por lançamento. A dos jovens já existe, com fila sem sinal.
3. Cor do ramo de cada célula conforme a vida escoteira (não prioritário).

Fora: Regra 173 (≤ 70% em 12 meses). Nada é calculado nem sugerido para a vida escoteira.
