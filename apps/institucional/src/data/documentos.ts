/**
 * Atas e documentos da página Transparência. PDFs ficam em `public/documents/` (`arquivo` é o caminho a
 * partir dali; o tamanho é lido no build); `href` aponta para uma página do site.
 *
 * Cada assembleia aparece só com a pasta da reunião no Drive institucional (compartilhada com quem tem o
 * link), onde ficam edital, propostas, ata e pareceres: publicar a ata é só pô-la na pasta.
 */
export type Documento = { titulo: string; arquivo?: string; href?: string };

export type Assembleia = {
  /** Data da reunião (AAAA-MM-DD). */
  data: string;
  titulo: string;
  /** Pasta da reunião no Drive, com todos os documentos. */
  pasta: string;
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
    pasta: 'https://drive.google.com/drive/folders/1nVLVtQaTDh2o9JB_NwIU-YHFgPKAxSam',
  },
];
