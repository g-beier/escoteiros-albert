import { getPostPermalink } from '~/utils/permalinks';

/**
 * Atas e documentos da página Transparência. PDFs ficam em `public/documents/` (`arquivo` é o caminho a
 * partir dali; o tamanho é lido no build); `href` aponta para uma página do site, como o edital no blog.
 *
 * Para publicar a ata de uma assembleia, coloque o PDF na pasta dela e acrescente à lista:
 *   { titulo: 'Ata', arquivo: 'assembleia2026/ata.pdf' }
 * Pareceres da Comissão Fiscal e prestações de contas aprovadas entram do mesmo jeito.
 */
export type Documento = { titulo: string; arquivo?: string; href?: string };

export type Assembleia = {
  /** Data da reunião (AAAA-MM-DD). */
  data: string;
  titulo: string;
  documentos: Documento[];
};

export const DOCUMENTOS_GRUPO: (Documento & { texto: string; download?: string })[] = [
  {
    titulo: 'Estatuto',
    texto: 'Finalidade, estrutura e regras de funcionamento da associação.',
    arquivo: 'geas-estatuto.pdf',
    download: 'geas-estatuto.pdf',
  },
  {
    titulo: 'Regulamento de grupo',
    texto: 'Como o grupo se organiza no dia a dia, complementando o estatuto.',
    arquivo: 'geas05-regulamento.pdf',
    download: 'geas-regulamento.pdf',
  },
];

/** Da mais recente para a mais antiga. */
export const ASSEMBLEIAS: Assembleia[] = [
  {
    data: '2026-12-12',
    titulo: 'Reunião ordinária da Assembleia de Grupo',
    documentos: [
      { titulo: 'Edital de convocação e pauta', href: getPostPermalink('edital-assembleia-2026') },
      {
        titulo: 'Proposta de alteração no Estatuto',
        arquivo: 'assembleia2026/Estatuto atual e proposto - Comparativo.pdf',
      },
      {
        titulo: 'Proposta de alteração no Regulamento de Grupo',
        arquivo: 'assembleia2026/Regulamento de grupo atual e proposto - Comparativo.pdf',
      },
      { titulo: 'Proposta de Regulamento Eleitoral', arquivo: 'assembleia2026/Regulamento eleitoral - Proposta.pdf' },
      {
        titulo: 'Proposta de Regulamento Patrimonial',
        arquivo: 'assembleia2026/Regulamento patrimonial - Proposta.pdf',
      },
    ],
  },
];
