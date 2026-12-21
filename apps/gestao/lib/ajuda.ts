export const HELP_PATH = "/ajuda";
export const POPS_PATH = `${HELP_PATH}/pops`;
export const PROCEDURES_SECTION = "procedimentos";

export function helpArticlePath(section: string, slug: string): string {
  return section === PROCEDURES_SECTION ? `${POPS_PATH}/${slug}` : `${HELP_PATH}/${section}/${slug}`;
}
