# Permissões por escopo: proposta

Situação: proposta, nada implementado. Substitui a seção 1 de `plano-go-live.md` quando for aprovada.

## O problema

Hoje cada pessoa tem um nível (Sem acesso, Consulta, Colaborador, Editor, Administrador) em cada um dos quatro módulos. O nível é tudo ou nada:

- **O Editor junta tarefas de pessoas diferentes.** Um único teste no banco (`can_edit_group`) libera 48 funções do Financeiro: conciliar, emitir recibo, mudar rubricas e definir mensalidades. No Associados, outro (`can_manage_associates`) libera 45: revisar cadastro, lançar frequência, cuidar da formação e excluir pessoas.
- **Telas comuns dependem do papel de um módulo.** Confirmar reserva de espaço exige ser Editor das Ações. Responder à previsão de presença por outra pessoa exige ser Administrador das Ações ou do Associados.
- **Tarefas de um módulo exigem o papel de outro.** O pagamento da inscrição de um jovem exige escrita no Associados e no Financeiro. A contagem de associados no site é só do Administrador do Associados.
- **Ler vaza de um módulo para outro.** Quem tem Consulta no Financeiro lê a tabela inteira de associados, inclusive nascimento e observações, mesmo com "Sem acesso" no Associados.

## O modelo

- Uma **permissão** é um texto `escopo:ação`, como `financeiro:revisar-lancamentos`. Ou a pessoa tem, ou não tem; não há níveis.
- O **escopo** é um assunto, não um módulo do menu. Mensalidades, frequência, formação, espaços e presença viram escopos próprios.
- **Ver é uma permissão.** Ter outra permissão do escopo inclui `ver`: a tela a marca sozinha e o banco a exige.
- **Revisão.** Quem edita sem ter a permissão de revisar grava "para revisar", como o Colaborador hoje.
- **O que vem da função continua automático**, sem permissão: responder pela própria presença, reservar espaço para a própria seção e marcar as ações pelas quais se responde.
- **Modelos** (Consulta, Colaborador, Editor, Tesouraria…) só preenchem as caixas na tela. Depois, cada pessoa tem a sua lista.
- O banco continua sendo quem decide (RLS e funções SQL). A tela só esconde o que não se pode fazer.

## Catálogo

"Hoje" é o menor nível que já permite a ação. É também a regra da conversão: ninguém ganha nem perde nada no dia da troca.

### Financeiro

| Permissão | Permite | Hoje |
| --- | --- | --- |
| `financeiro:ver` | Resumo, lançamentos, relatórios e exportações | Consulta |
| `financeiro:editar-lancamentos` | Criar, mudar e excluir lançamentos e anexos | Colaborador |
| `financeiro:revisar-lancamentos` | Revisar, sinalizar e desfazer a revisão | Editor |
| `financeiro:editar-em-lote` | Travar, mover de conta e importar lançamentos | Administrador |
| `financeiro:conciliar-extrato` | Importar OFX, vincular e ignorar linhas | Editor |
| `financeiro:emitir-recibos` | Recibos, dispensas e notas | Editor |
| `financeiro:assinar-recibos` | Trocar a assinatura e apagar notas com falha | Administrador |
| `financeiro:configurar` | Contas, rubricas e formas de pagamento | Editor |

### Mensalidades e dívidas

| Permissão | Permite | Hoje |
| --- | --- | --- |
| `mensalidades:ver` | Controle de mensalidades | Consulta (Financeiro) |
| `mensalidades:editar` | Situação do mês, isenções e valor por pessoa | Editor (Financeiro) |
| `mensalidades:configurar` | Valores do ano e do registro | Editor (Financeiro) |
| `dividas:ver-nomes` | Ver quem deve, e não só o número do devedor | Editor (Financeiro) |
| `dividas:editar` | Acordos, correção e exclusão de dívidas | Editor (Financeiro) |

### Associados

| Permissão | Permite | Hoje |
| --- | --- | --- |
| `associados:ver` | Cadastro, familiares, controle e vida escoteira | Consulta |
| `associados:editar-cadastro` | Cadastro, familiares, funções, passagens e desligamento | Colaborador |
| `associados:inscrever` | Assistente de inscrição de jovens | Colaborador |
| `associados:revisar-cadastro` | Revisar, corrigir a entrada e editar em lote | Editor |
| `associados:editar-controle` | Marcar itens do Controle de dados | Colaborador |
| `associados:editar-vida-escoteira` | Linha do tempo e estrelas | Editor |
| `associados:excluir` | Pedir e cancelar a exclusão definitiva | Editor |
| `associados:configurar` | Seções, equipes e itens de controle | Editor |

### Frequência, formação e presença

| Permissão | Permite | Hoje |
| --- | --- | --- |
| `frequencia:ver` | Grades de frequência | Consulta (Associados) |
| `frequencia:lancar` | Fazer a chamada de jovens e adultos | Editor (Associados) |
| `frequencia:configurar` | Períodos e regras | Editor (Associados) |
| `formacao:ver` | Plano de formação | Consulta (Associados) |
| `formacao:editar` | Cursos, necessidades, inscrições e preços | Editor (Associados) |
| `presenca:responder-por-outros` | Responder à previsão por outra pessoa | Administrador (Ações ou Associados) |

### Ações e espaços

| Permissão | Permite | Hoje |
| --- | --- | --- |
| `acoes:ver` | Calendário, acompanhamento e relatórios | Consulta |
| `acoes:criar` | Criar ações e eventos e mudar os seus | Colaborador |
| `acoes:editar-eventos` | Mudar qualquer evento | Editor |
| `acoes:editar-acoes` | Mudar qualquer ação | Editor |
| `acoes:marcar-acompanhamento` | Marcar ações de qualquer responsável | Editor |
| `acoes:revisar-acoes` | Revisar ações, eventos e marcas | Editor |
| `acoes:planejar` | Plano do ano, supersábados e seção de serviço | Editor |
| `acoes:configurar` | Áreas, órgãos e ordem | Editor |
| `espacos:reservar-para-todos` | Reservar para qualquer seção e em sábados passados | Editor (Ações) |
| `espacos:confirmar-reservas` | Confirmar os pedidos à Comunidade | Editor (Ações) |
| `espacos:configurar` | Cadastrar espaços e formulários | Editor (Ações) |

### Inventário

| Permissão | Permite | Hoje |
| --- | --- | --- |
| `inventario:ver` | Materiais, movimentos e folha de conferência | Consulta |
| `inventario:editar-materiais` | Cadastrar e movimentar material | Colaborador |
| `inventario:revisar-movimentacoes` | Revisar e desfazer a revisão | Editor |
| `inventario:contar-estoque` | Registrar a contagem | Editor |
| `inventario:configurar` | Divisões, famílias, variações e junção de materiais | Editor |

### Gestão

| Permissão | Permite | Hoje |
| --- | --- | --- |
| `site:publicar-contas` | Contas na página Transparência | Administrador (Financeiro) |
| `site:publicar-contagem` | Contagem de associados no site | Administrador (Associados) |
| `historico:ver` | Histórico dos escopos que a pessoa vê | Editor de cada módulo |
| `dados:importar` | Importar planilhas nos escopos que a pessoa configura | Editor ou Administrador |
| `usuarios:gerenciar` | Dar e tirar permissões e ligar o acesso ao associado | Administrador |

## Pontos que a conversão não resolve sozinha

- **Administrador de um só módulo.** Hoje ele dá acesso só ao próprio módulo. `usuarios:gerenciar` valeria para tudo, então a conversão só a daria a quem administra os quatro. Os demais precisam de decisão, um a um.
- **`historico:ver` e `dados:importar`** atravessam os módulos. O alcance vem das outras permissões da pessoa, para ninguém ver o histórico de um escopo que não vê.
- **Pagamento na inscrição.** Continua pedindo duas permissões: `associados:inscrever` e `financeiro:editar-lancamentos`.
- **Leitura de associados pelo Financeiro.** Passa a trazer só o necessário (nome, ramo, situação). É a única mudança que tira algo de alguém, e de propósito.

## Proteções

- Ninguém tira de si `usuarios:gerenciar`, e o grupo nunca fica sem alguém que a tenha.
- Toda mudança entra no Histórico: quem mudou, de quem, o que ganhou e o que perdeu.
- Permissão desconhecida é recusada pelo banco. Um teste compara a lista do código com a do banco.

## Etapas

Cada etapa deixa o app funcionando e pode ir ao ar sozinha.

1. **Base.** Catálogo, tabela de permissões por pessoa, `has_permission` e conversão dos níveis atuais. Os testes de nível antigos passam a consultar as permissões. Nada muda para quem usa.
2. **Escopos comuns e Ações.** Espaços, presença e Ações usam as permissões novas.
3. **Associados, frequência e formação.**
4. **Financeiro, mensalidades e dívidas**, com a leitura reduzida de associados.
5. **Inventário, site, histórico e importação.**
6. **Tela de Usuários.** Uma página por pessoa, com as permissões por escopo e os modelos.
7. **Limpeza.** Saem os níveis, as colunas `*_role` e os textos que falam em Editor e Colaborador (33 arquivos de conteúdo, entre guias e POPs).

A tela vem depois dos escopos porque uma caixa que ainda não vale no banco enganaria quem dá o acesso.

Tamanho medido: 499 funções SQL (cerca de 190 com teste de nível), 96 regras de leitura e 154 arquivos TypeScript que citam permissões.
