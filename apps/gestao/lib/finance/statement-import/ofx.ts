import { computePeriod, computeTotals, headerSignature, isPreviousBalance, matchIgnore, splitKind } from "./profile";
import { collapseSpaces } from "./text";
import type { IgnoredRow, OfxAccount, OfxProfileSettings, OfxStatement, StatementIssue, StatementLine } from "./types";
import { isoDate, parseAmount } from "./values";

function decodeEntities(value: string) {
  return value
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&");
}

/** Value of the first `<TAG>` in the block; works with and without closing tags (SGML or XML OFX). */
function tag(block: string, name: string): string | undefined {
  const match = new RegExp(`<${name}>([^<\\r\\n]*)`, "i").exec(block);
  if (!match) return undefined;
  const value = collapseSpaces(decodeEntities(match[1]));
  return value === "" ? undefined : value;
}

/** First aggregate `<NAME>...` up to its closing tag, or to the next sibling/parent close when SGML omits it. */
function aggregate(text: string, name: string): string | undefined {
  const match = new RegExp(`<${name}>([\\s\\S]*?)(?:</${name}>|$)`, "i").exec(text);
  return match?.[1];
}

/**
 * Hora de um DTPOSTED (YYYYMMDDhhmmss[.xxx][[-3:BRT]]) no fuso de São Paulo, "hh:mm:ss"; sem hora no valor, null.
 * 000000 conta como sem hora. Sem fuso, vale como hora local (os bancos brasileiros escrevem assim, apesar da norma
 * dizer GMT). Uma hora que, convertida, cai em outro dia fica de fora: a data da linha é a do banco e não muda.
 */
export function parseOfxTime(raw: string | undefined): string | null {
  const match = /^\d{8}(\d{2})(\d{2})(\d{2})?(?:\.\d+)?\s*(?:\[\s*([+-]?\d+(?:\.\d+)?)\s*(?::[^\]]*)?\])?/.exec(
    raw?.trim() ?? "",
  );
  if (!match) return null;
  const [hours, minutes, seconds] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  // 000000 é como os bancos escrevem "sem hora" (só a data importa)
  if (hours === 0 && minutes === 0 && seconds === 0) return null;
  const offsetHours = match[4] === undefined ? SAO_PAULO_OFFSET : Number(match[4]);
  const local = hours * 3600 + minutes * 60 + seconds + Math.round((SAO_PAULO_OFFSET - offsetHours) * 3600);
  if (local < 0 || local >= 86_400) return null;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(local / 3600))}:${pad(Math.floor(local / 60) % 60)}:${pad(local % 60)}`;
}

/** São Paulo não tem horário de verão desde 2019. */
const SAO_PAULO_OFFSET = -3;

/**
 * Hora só conta quando diz algo: um arquivo em que todas as linhas têm a mesma hora (00:00:00 do Nubank,
 * 10:00:00 de outros bancos) não traz horário de verdade, e as horas saem de todas.
 */
function keepRealTimes(lines: StatementLine[]) {
  const times = new Set(lines.map((line) => line.time ?? null));
  if (times.size > 1 || lines.length === 1) return;
  for (const line of lines) delete line.time;
}

/** OFX dates: YYYYMMDD[hhmmss[.xxx]][[-3:BRT]]. Only the calendar date is kept (the time: `parseOfxTime`). */
export function parseOfxDate(raw: string | undefined): string | null {
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(raw?.trim() ?? "");
  return match ? isoDate(Number(match[1]), Number(match[2]), Number(match[3])) : null;
}

/** OFX amounts use a dot, but some banks write a comma decimal. */
function parseOfxAmount(raw: string | undefined) {
  if (!raw) return null;
  const value = raw.trim();
  const decimal = /,\d{1,2}$/.test(value) && !/\.\d{1,2}$/.test(value) ? "comma" : "dot";
  return parseAmount(value, decimal);
}

function countNewlines(text: string, from: number, to: number) {
  let count = 0;
  for (let i = from; i < to; i += 1) if (text.charCodeAt(i) === 10) count += 1;
  return count;
}

/**
 * Parse an OFX 1.x (SGML, closing tags optional) or 2.x (XML) bank statement.
 * The header's ENCODING/CHARSET are ignored: decode the bytes with `decodeBytes` first.
 * `sourceRow` is the file line of each `<STMTTRN>`.
 */
export function readOfx(text: string): OfxStatement {
  const errors: StatementIssue[] = [];
  const lines: StatementLine[] = [];
  const start = text.search(/<OFX>/i);
  if (start < 0) {
    errors.push({ sourceRow: 1, message: "Arquivo OFX sem a tag <OFX>." });
    return { lines, errors, ignored: [], totals: computeTotals(lines), account: {}, signature: "ofx:" };
  }
  const body = text.slice(start);

  const account: OfxAccount = {};
  const fi = aggregate(body, "FI");
  const org = fi ? tag(fi, "ORG") : undefined;
  if (org) account.org = org;
  const acctFrom = aggregate(body, "BANKACCTFROM") ?? aggregate(body, "CCACCTFROM") ?? "";
  const bankId = tag(acctFrom, "BANKID");
  const branchId = tag(acctFrom, "BRANCHID");
  const acctId = tag(acctFrom, "ACCTID");
  const currency = tag(body, "CURDEF");
  if (bankId) account.bankId = bankId;
  if (branchId) account.branchId = branchId;
  if (acctId) account.acctId = acctId;
  if (currency) account.currency = currency;

  const transactionStart = /<STMTTRN>/gi;
  let match: RegExpExecArray | null;
  let lastIndex = 0;
  let lastLine = 1 + countNewlines(text, 0, start);
  while ((match = transactionStart.exec(body))) {
    const rest = body.slice(match.index + match[0].length);
    const end = rest.search(/<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>/i);
    const block = end < 0 ? rest : rest.slice(0, end);
    lastLine += countNewlines(body, lastIndex, match.index);
    lastIndex = match.index;
    const sourceRow = lastLine;

    const problems: string[] = [];
    const date = parseOfxDate(tag(block, "DTPOSTED"));
    if (!date) problems.push(`DTPOSTED inválido "${tag(block, "DTPOSTED") ?? ""}"`);
    const amountCents = parseOfxAmount(tag(block, "TRNAMT"));
    if (amountCents === null) problems.push(`TRNAMT inválido "${tag(block, "TRNAMT") ?? ""}"`);
    if (problems.length > 0 || !date || amountCents === null) {
      errors.push({ sourceRow, message: problems.join("; ") + "." });
      continue;
    }
    const memo = tag(block, "MEMO");
    const name = tag(block, "NAME");
    const line: StatementLine = { date, amountCents, description: memo ?? name ?? "", sourceRow };
    const time = parseOfxTime(tag(block, "DTPOSTED"));
    if (time) line.time = time;
    if (memo && name && memo !== name) line.counterparty = name;
    const fitId = tag(block, "FITID");
    if (fitId) line.externalId = fitId;
    const trnType = tag(block, "TRNTYPE");
    if (trnType) line.trnType = trnType.toUpperCase();
    const checkNumber = tag(block, "CHECKNUM");
    if (checkNumber) line.checkNumber = checkNumber;
    const reference = tag(block, "REFNUM");
    if (reference) line.reference = reference;
    if (name) line.payee = name;
    lines.push(line);
  }
  keepRealTimes(lines);

  const result: OfxStatement = {
    lines,
    errors,
    ignored: [],
    totals: computeTotals(lines),
    account,
    signature: headerSignature(account),
    ...computePeriod(lines),
  };
  const transactionList = aggregate(body, "BANKTRANLIST") ?? body;
  const periodFrom = parseOfxDate(tag(transactionList, "DTSTART"));
  const periodTo = parseOfxDate(tag(transactionList, "DTEND"));
  if (periodFrom) result.periodFrom = periodFrom;
  if (periodTo) result.periodTo = periodTo;
  const ledger = aggregate(body, "LEDGERBAL");
  const closing = ledger ? parseOfxAmount(tag(ledger, "BALAMT")) : null;
  if (closing !== null) result.closingBalanceCents = closing;
  return result;
}

const MEMO_SEPARATOR = " - ";

/**
 * Apply a saved OFX profile: drop `ignoreIf` matches and fill kind/counterparty,
 * either by splitting "Tipo - Nome - CPF/CNPJ - Banco" (memoSplit) or by kind prefixes.
 */
export function applyOfxProfile(parsed: OfxStatement, settings: OfxProfileSettings): OfxStatement {
  const ignored: IgnoredRow[] = [...parsed.ignored];
  const lines: StatementLine[] = [];
  let openingBalanceCents = parsed.openingBalanceCents;
  for (const original of parsed.lines) {
    const ignoredBy = matchIgnore(original.description, settings.ignoreIf);
    if (ignoredBy) {
      ignored.push({ sourceRow: original.sourceRow, reason: `Contém "${ignoredBy}"` });
      // O Itaú lança o saldo anterior como pseudo-transação: vira o saldo inicial.
      if (openingBalanceCents === undefined && isPreviousBalance(original.description))
        openingBalanceCents = original.amountCents;
      continue;
    }
    const line: StatementLine = { ...original };
    const parts = settings.memoSplit ? line.description.split(MEMO_SEPARATOR).map((part) => part.trim()) : [];
    if (parts.length > 1 && parts[0]) {
      line.kind = parts[0];
      if (parts[1]) line.counterparty = parts[1];
    } else {
      const split = splitKind(line.description, settings.kindPrefixes);
      if (split) {
        line.kind = split.kind;
        if (split.counterparty && !original.counterparty) line.counterparty = split.counterparty;
      }
    }
    lines.push(line);
  }
  ignored.sort((a, b) => a.sourceRow - b.sourceRow);
  const totals = computeTotals(lines);
  const result: OfxStatement = { ...parsed, lines, ignored, totals };
  if (openingBalanceCents !== undefined) {
    result.openingBalanceCents = openingBalanceCents;
    if (parsed.closingBalanceCents !== undefined) {
      result.balanceCheck = { ok: openingBalanceCents + totals.netCents === parsed.closingBalanceCents };
    }
  }
  return result;
}
