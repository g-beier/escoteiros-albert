/** Shift+clique: da última linha clicada até esta, nos dois sentidos; sem a primeira na lista, só esta. */
export function idRange(ids: string[], from: string | null, to: string): string[] {
  const end = ids.indexOf(to);
  const start = from === null ? end : ids.indexOf(from);
  if (start < 0 || end < 0) return [to];
  return ids.slice(Math.min(start, end), Math.max(start, end) + 1);
}
