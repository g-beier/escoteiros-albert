---
title: Apresentação
summary: Como o módulo Inventário organiza os materiais, as localizações e as movimentações do patrimônio do grupo.
module: inventario
order: 0
---

O módulo **Inventário** reúne o patrimônio do Grupo Escoteiro. Ele ajuda a localizar materiais antes de uma atividade, conferir as quantidades e as condições de uso e entender o que mudou desde a última conferência.

Consulte o [modelo do Inventário](modelo-do-inventario.md) para entender como os registros do módulo se relacionam.

## Materiais, peças e lotes

O **material** é o tipo de item cadastrado, como uma barraca de quatro lugares ou uma caneca de alumínio. A forma de controle depende de como o grupo precisa acompanhar esse material.

- **Por peça.** Cada unidade tem seu próprio registro, com localização, condição e histórico. É o caso de uma barraca que pode receber uma etiqueta e ser transferida ou encaminhada para manutenção.
- **Por quantidade.** Unidades com as mesmas características são reunidas em um **lote**. Canecas em boas condições e canecas danificadas podem ficar em lotes distintos, mesmo guardadas no mesmo lugar. Para materiais consumíveis, o cadastro também pode indicar o estoque mínimo e os lotes podem ter validade.

A **divisão** indica onde o material está guardado. Uma divisão pode conter subdivisões, como Cozinha, Estante de canecas e segunda prateleira. Já a **família** agrupa materiais que compartilham o mesmo código de família na etiqueta, como diferentes modelos de barraca.

## Movimentações e conferência

As **movimentações** registram o que aconteceu com o patrimônio. Uma entrada acrescenta peças ou unidades. Uma transferência muda o local. Uma baixa registra uma saída definitiva e preserva o motivo, como consumo, perda ou descarte. A correção de contagem ajusta um saldo registrado incorretamente. Os registros de quem não revisa e os feitos pelo registro rápido ficam **Para revisar**.

## Lojinha e Financeiro

O Inventário indica quais lotes estão à venda e o preço de cada um. O Financeiro registra os itens vendidos e o valor recebido ou a receber. Ao salvar uma venda com itens, a quantidade sai do lote correspondente, inclusive quando o pagamento fica pendente.

## Guias do Inventário

1. [Cadastre materiais e registre entradas](registrar-entrada-de-material.md) para montar ou repor o estoque.
2. [Registre retiradas, baixas e correções](registrar-saida-de-material.md) conforme o que aconteceu com o material.
3. [Registre vendas da Lojinha](registrar-venda-da-lojinha.md) para acompanhar o fluxo entre o Inventário e o Financeiro.
4. [Confira o estoque](conferir-o-estoque.md) com a folha impressa e registre as diferenças.
5. [Revise as movimentações](revisar-as-movimentacoes.md) feitas por outras pessoas ou pelo celular.
6. [Organize divisões e materiais](organizar-divisoes-e-materiais.md) para a lista seguir a arrumação da sede.

## Onde consultar o Inventário

- [**Materiais**](/inventario/materiais) é o ponto de partida para localizar um item, consultar peças e lotes por divisão e imprimir a folha de conferência.
- [**Movimentações**](/inventario/movimentacoes) reúne o histórico das alterações e permite filtrar os registros por tipo ou situação de revisão.
- [**Configurações**](/inventario/configuracoes), para quem tem a permissão **Configurar**, reúne as divisões e subdivisões onde o patrimônio fica guardado e as famílias usadas na identificação dos materiais.
