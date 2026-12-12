import { statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Tamanho de um arquivo de `public/documents`, lido no build ("2,4 MB"), para o rótulo do link nunca ficar
 * desatualizado quando o PDF é trocado. Sem o arquivo, devolve vazio e o rótulo fica só "PDF".
 */
export function tamanhoDocumento(arquivo: string): string {
  try {
    const bytes = statSync(join(process.cwd(), 'public', 'documents', arquivo)).size;
    const mb = bytes / (1024 * 1024);
    return mb >= 1
      ? `${mb.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} kB`;
  } catch {
    return '';
  }
}
