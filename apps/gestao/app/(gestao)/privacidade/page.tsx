import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Link } from "@geas/ui/components/link";

export const metadata: Metadata = {
  title: "Privacidade · GEAS Gestão",
  description: "Como o Gestão do Grupo Escoteiro Albert Schweitzer trata os dados de quem usa o app",
};

/** Atualize junto com o texto: aparece no topo da página. */
const UPDATED_ON = "23 de dezembro de 20261º de dezembro de 2026";
const CONTACT = "diretoria@escoteirosalbert.com.br";

/** Política de privacidade do app (pública: link da tela de consentimento do Google e do login). */
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <p className="text-sm font-medium text-primary">GEAS Gestão</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">Política de privacidade</h1>
      <p className="mt-2 text-sm text-muted-foreground">Atualizada em {UPDATED_ON}</p>

      <div className="mt-8 space-y-8 leading-relaxed">
        <Section title="Sobre o app">
          <p>
            O Gestão é o sistema interno do Grupo Escoteiro Albert Schweitzer (CNPJ 17.582.094/0001-57), usado pela
            diretoria e pela equipe do grupo para cuidar das finanças, do inventário de materiais, do cadastro de
            associados e do planejamento das atividades. Só entra quem o administrador de algum módulo do Gestão
            cadastrou. O grupo é o controlador dos dados tratados aqui, nos termos da Lei Geral de Proteção de Dados
            (Lei 13.709/2018).
          </p>
        </Section>

        <Section title="O que usamos da sua conta Google">
          <p>
            O login é feito com o Google. O app pede apenas os escopos <code>openid</code> e <code>email</code> e recebe
            do Google:
          </p>
          <ul className="list-disc space-y-1 pl-6">
            <li>seu endereço de e-mail e a confirmação de que ele foi verificado pelo Google;</li>
            <li>o identificador da sua conta Google, que liga a conta ao seu cadastro no primeiro login.</li>
          </ul>
          <p>
            Não pedimos seu nome, sua foto, seus contatos nem acesso a Gmail, Drive, Agenda ou qualquer outro serviço do
            Google. Esses dados servem só para saber quem está entrando e se o e-mail tem acesso ao grupo.
          </p>
          <p>
            O uso das informações recebidas das APIs do Google segue a{" "}
            <a
              className="underline underline-offset-2"
              href="https://developers.google.com/terms/api-services-user-data-policy"
              rel="noopener noreferrer"
              target="_blank"
            >
              Política de Dados do Usuário dos Serviços de API do Google
            </a>
            , incluindo os requisitos de uso limitado. Não vendemos, não compartilhamos e não usamos esses dados para
            publicidade.
          </p>
        </Section>

        <Section title="O que o app guarda sobre quem usa">
          <ul className="list-disc space-y-1 pl-6">
            <li>
              <strong>Cadastro de acesso:</strong> e-mail, identificador da conta Google, data do cadastro, último login
              e os papéis que você tem em cada módulo.
            </li>
            <li>
              <strong>Sessões:</strong> data de início, último uso e validade de cada sessão aberta. O banco guarda
              apenas uma impressão digital (hash) do código da sessão, nunca o código em si.
            </li>
            <li>
              <strong>Histórico de alterações:</strong> quem criou, alterou ou revisou cada registro e quando, para que
              o grupo possa prestar contas do que foi feito.
            </li>
            <li>
              <strong>Vínculo com o associado:</strong> se você também é associado do grupo, seu acesso pode ser ligado
              ao seu cadastro de associado, para o app mostrar o que é da sua seção (por exemplo, os aniversários dos
              jovens de quem você é escotista).
            </li>
          </ul>
          <p>
            O servidor também registra os acessos ao app (endereço IP, navegador, página pedida e horário), para
            segurança e correção de falhas. Esses registros são apagados depois de 30 dias.
          </p>
          <p>O app não pede sua localização e não usa ferramentas de análise de navegação ou de publicidade.</p>
        </Section>

        <Section title="Cookies e dados no seu aparelho">
          <ul className="list-disc space-y-1 pl-6">
            <li>
              <strong>Sessão</strong> (essencial): mantém você conectado. É renovado a cada uso e expira depois de 30
              dias sem uso. Ao clicar em “Sair”, o cookie e a sessão são apagados.
            </li>
            <li>
              <strong>Login</strong> (essencial): durante a entrada, um cookie temporário protege a volta do Google
              contra falsificação. Expira em 10 minutos.
            </li>
            <li>
              <strong>Preferências de tela</strong>, como as colunas escolhidas nas listas, a largura de uma coluna ou a
              posição do Calendário. Ficam no seu navegador e servem apenas para montar a tela; não vão para o banco de
              dados. Os filtros da última lista aberta também ficam no navegador, só até você fechar a aba.
            </li>
            <li>
              <strong>Telas sem internet:</strong> as telas de Registro rápido e os últimos meses abertos do
              acompanhamento das ações ficam guardados no aparelho para abrir sem sinal. Elas trazem as listas do grupo
              que usam, inclusive nomes: os dos jovens, na frequência, e os dos adultos responsáveis, nas ações. São
              apagadas quando você sai ou quando o app volta para a tela de login. Em aparelho emprestado, saia da conta
              ao terminar.
            </li>
            <li>
              <strong>Fila de envio:</strong> o que você registra sem sinal fica guardado no aparelho até ser enviado ou
              descartado, mesmo que você saia do app; a fila só aparece para quem fez o registro.
            </li>
          </ul>
        </Section>

        <Section title="Dados dos associados">
          <p>O Gestão guarda, inclusive de crianças e adolescentes:</p>
          <ul className="list-disc space-y-1 pl-6">
            <li>
              <strong>Cadastro:</strong> nome e apelido, datas (nascimento, entrada, promessa), situação do registro,
              ramo, seção e funções, familiares e quem é o responsável legal e o financeiro, e observações da equipe.
            </li>
            <li>
              <strong>Inscrição:</strong> as etapas já cumpridas, com data e observação, como a entrega da ficha médica.
              O app registra só que ela foi entregue; o conteúdo não entra aqui.
            </li>
            <li>
              <strong>Vida escoteira:</strong> períodos em cada ramo, estrelas de atividade e períodos que não contam,
              como afastamentos.
            </li>
            <li>
              <strong>Frequência:</strong> presenças e faltas nas atividades.
            </li>
            <li>
              <strong>Financeiro:</strong> mensalidades, vendas, dívidas em aberto e lançamentos ligados ao associado.
            </li>
          </ul>
          <p>
            Dos adultos, guarda também a previsão de presença, com a observação que a pessoa escrever, as ações pelas
            quais responde e o plano de formação: níveis e cursos feitos e previstos, quem acompanha a formação e se o
            grupo paga o curso.
          </p>
          <p>
            Contatos, documentos e dados de saúde dos associados não ficam no Gestão: continuam no Paxtu, o sistema da
            União dos Escoteiros do Brasil. A exceção é o CPF de quem recebe um recibo, explicada abaixo.
          </p>
          <p>
            Esses dados são usados apenas para a administração do grupo e só são vistos por usuários cadastrados,
            conforme o papel de cada um. A previsão de presença dos adultos, com as observações, é vista por todos os
            usuários do app.
          </p>
          <p>
            Os dados do cadastro vêm da ficha de associação e do termo de consentimento assinados pelo associado ou, no
            caso de crianças e adolescentes, por um dos pais ou pelo responsável legal, como pede o art. 14 da LGPD. O
            tratamento fica dentro do que esses documentos autorizam. O consentimento pode ser revogado a qualquer
            momento pelo contato no fim desta página; o que o grupo precisa guardar para prestar contas, como os
            lançamentos financeiros, é mantido pelo tempo que a lei exigir.
          </p>
        </Section>

        <Section title="Recibos">
          <p>
            Para emitir um recibo de doação ou de pagamento, o app guarda o nome e o CPF ou CNPJ de quem doou ou
            recebeu, o valor e a data, mesmo que a pessoa não seja associada. Guarda também o nome, o CPF e a assinatura
            da pessoa na presidência do grupo, que assina os recibos de doação. Só usuários do Financeiro veem esses
            dados. Os recibos são mantidos para que a segunda via saia igual e para a prestação de contas.
          </p>
        </Section>

        <Section title="Onde os dados ficam e quem acessa">
          <p>
            Os dados ficam em servidores contratados pelo grupo na Microsoft Azure, no Brasil (região de São Paulo), com
            conexão criptografada. Cada usuário só vê os dados do próprio grupo e, dentro dele, só o que o seu papel
            permite. Não repassamos dados a terceiros, exceto quando a lei exigir.
          </p>
          <p>
            O site do grupo é público e pode mostrar dois resumos vindos do Gestão, quando a diretoria os publica: as
            contas, só com totais por rubrica e por mês, e a quantidade de jovens e de adultos ativos. Nenhum deles traz
            nomes nem dados de uma pessoa.
          </p>
        </Section>

        <Section title="Por quanto tempo">
          <p>
            O acesso vale enquanto um administrador do Gestão mantiver seu cadastro. Quando você perde o acesso a todos
            os módulos, suas sessões são encerradas e a conta Google deixa de estar ligada ao cadastro. O e-mail e o
            histórico de alterações continuam guardados para preservar a autoria dos registros e a prestação de contas
            do grupo.
          </p>
          <p>
            Associados desligados continuam no cadastro como histórico do grupo. Quando um associado é excluído, o
            cadastro fica oculto por 60 dias, para corrigir um engano, e depois é apagado, com os dados ligados a ele e
            os familiares que não estejam ligados a outro jovem. O histórico de alterações, visto só pela equipe do
            módulo, mantém o registro do que foi feito, inclusive da exclusão, com dados básicos como nome e datas.
          </p>
          <p>
            Quem tem lançamentos ou dívidas no Financeiro não pode ser excluído, porque eles fazem parte da prestação de
            contas. Quem tem acesso ao app precisa antes ter o acesso desligado do cadastro.
          </p>
          <p>
            As cópias de segurança automáticas do banco são guardadas por 7 dias; depois disso, o que foi apagado do
            banco deixa de existir também nelas.
          </p>
        </Section>

        <Section title="Seus direitos">
          <p>
            Você pode pedir a confirmação de que tratamos seus dados, acesso, correção, anonimização ou exclusão do que
            não precisarmos guardar, além de informações sobre o uso, como prevê o art. 18 da LGPD. Também pode retirar
            o acesso do app à sua conta a qualquer momento em{" "}
            <a
              className="underline underline-offset-2"
              href="https://myaccount.google.com/connections"
              rel="noopener noreferrer"
              target="_blank"
            >
              myaccount.google.com/connections
            </a>
            .
          </p>
          <p>
            Os pedidos sobre dados de crianças e adolescentes podem ser feitos pelos pais ou responsáveis. Pedidos e
            dúvidas:{" "}
            <a className="underline underline-offset-2" href={`mailto:${CONTACT}`}>
              {CONTACT}
            </a>
            .
          </p>
        </Section>

        <Section title="Mudanças nesta política">
          <p>Quando esta política mudar, a data no topo da página será atualizada.</p>
        </Section>
      </div>

      <p className="mt-12 border-t pt-6 text-sm">
        <Link className="underline underline-offset-2" href="/login">
          Entrar no Gestão
        </Link>
      </p>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
