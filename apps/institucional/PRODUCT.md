# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Site estático público em `escoteirosalbert.com.br` (Astro 7 + Tailwind v4), lido sobretudo no celular. Sem app nativo.

## Users

**Público principal: famílias novas.** Pais e responsáveis de Porto Alegre, em especial da Zona Norte, que procuram
escotismo para um filho e decidem se vão levá-lo a uma atividade de sábado. Querem saber onde fica, quando
acontece, quanto custa, para que idade serve e se podem confiar no grupo.

Públicos secundários, atendidos depois das famílias novas:

- **Adultos interessados em ser voluntários** (`/adultos`, `/adultos/funcoes`).
- **Membros atuais e a comunidade**, que acompanham o blog, os editais de assembleia e a prestação de contas
  (`/transparencia`).

## Product Purpose

O site apresenta o Grupo Escoteiro Albert Schweitzer (GEAS), com mais de 50 anos de história, e leva famílias novas
até o grupo.

O sucesso é uma de duas ações:

1. **Visita num sábado.** A família aparece numa atividade (a partir das 13h30, na sede) e faz o registro
   provisório.
2. **Contato pelo WhatsApp.** A família manda uma mensagem ao grupo antes de vir.

Todo o resto (blog, transparência, voluntariado) apoia essa decisão ou serve aos públicos secundários.

## Positioning

É um grupo de bairro com sede fixa: Rua Coronel Camisão, 30, Higienópolis, junto ao Colégio Pastor Dohms. Tem
atividades todo sábado à tarde, adultos voluntários identificados, mais de 50 anos de história e finanças publicadas
(o Realizado da prestação de contas). O nome homenageia Albert Schweitzer e a ideia de "reverência pela vida".

## Operating Context

- **Caminho de entrada:**
  1. Visita num sábado e registro provisório, válido por 30 dias.
  2. Um mês participando das atividades.
  3. Registro definitivo, válido por 12 meses.

  Esses passos estão no bloco "Venha ser escoteiro" da home.
- **Ramos por idade:**
  - Lobinho: de 6½ a 10 anos.
  - Escoteiro: de 11 a 14 anos.
  - Sênior: de 15 a 17 anos.
  - Pioneiro: de 18 a 21 anos.
- **Horários:** sábados das 13h30 às 18h, com encerramento às 17h30 em junho, julho e agosto. Acampamentos,
  excursões e mutirões podem ter outros horários.
- **Custos:** registro provisório, taxa anual da UEB, mensalidade do grupo, eventos, materiais e uniforme. Os valores
  ficam na FAQ de `src/pages/index.astro` e mudam todo ano.
- **Sistemas ao redor:**
  - O Paxtu é o sistema oficial da UEB, onde ficam os dados pessoais.
  - O Gestão (`apps/gestao`) é o app interno do grupo. A página Transparência lê dele, no navegador, as contas e a contagem de
    associados que os administradores publicaram (`/publico/*`).
- **Contatos:** WhatsApp, e-mail da diretoria, Facebook e Instagram (`src/navigation.js`). O grupo é ligado à
  Comunidade Martin Luther.

## Capabilities and Constraints

- **Páginas:**
  - Home: hero, depoimentos, destaques do blog, FAQ, passos para entrar, contato e mapa.
  - `/escotismo`, `/ciclo-programa`, `/adultos`, `/adultos/funcoes` e `/transparencia`.
  - Blog: posts em Markdown/MDX, com categorias e tags.
  - A loja existe no código, mas está desligada.
- **Hospedagem:** o site é estático e o deploy é manual, por FTP, numa hospedagem que não é do grupo. Não há servidor,
  formulário com backend nem arquivos de configuração do host (`_redirects` etc.).
- **Idioma e tema:** só pt-BR e só tema claro (`light:only` em `src/config.yaml`).
- **Transparência:** o build falha se não conseguir gerar os dados do Realizado. Com banco local (dados falsos), a
  seção é publicada vazia.

## Brand Commitments

- **Nome:** Grupo Escoteiro Albert Schweitzer, ou G.E. Albert Schweitzer, GEAS ou "o Albert". Nas redes, `@GEAS38RS`.
- **Identidade visual:** seguir o Manual de Identidade Visual (MIV) dos Escoteiros do Brasil e do GEAS, com as cores
  e fontes do manual e o logo do grupo. Os detalhes estão em DESIGN.md.
- **Tom:** acolhedor e direto, falando com a família por "você" ("O Grupo Escoteiro ideal para você", "Venha ser
  escoteiro").

## Evidence on Hand

- **Depoimentos reais:** `src/content/testimonials.json`.
- **Voluntários:** `src/content/volunteers.json`.
- **Posts:** cerca de 30, em `src/content/post/`, incluindo a história do grupo e a biografia de Albert Schweitzer.
- **Fotos:** em `src/assets/images/`, entre elas o hero, escotista, dirigente e fórum de jovens.
- **Prestação de contas:** o Realizado, gerado pelo Gestão.
- **Nada inventado:** depoimentos, números, fatos, nomes e fotos só reais. Não publicar texto de exemplo, depoimento
  fictício nem estatística sem fonte. Se faltar conteúdo, deixar a lacuna à vista e não preencher.

## Product Principles

1. **A família decide em uma tela.** Onde, quando, quanto custa, que idade e como entrar ficam a um toque da home.
2. **A próxima ação é sempre concreta.** Vir num sábado ou chamar no WhatsApp. Nada de contato genérico.
3. **Confiança se mostra com fato.** História, adultos com nome e função, contas publicadas. Nada de adjetivo vazio.
4. **Crianças são protegidas antes de serem mostradas.** Foto de menor só com autorização. Nunca nome junto do rosto
   de um menor.

## Accessibility & Inclusion

- **Celular primeiro:** o público lê sobretudo no celular.
- **Contraste:** texto sempre nos tons `ACESSÍVEL` da escala da marca (ver DESIGN.md).
- **Imagens de menores:** só com autorização de uso de imagem. Texto alternativo descreve a cena, sem identificar a
  criança.
