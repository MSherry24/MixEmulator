/**
 * MIXAL line parser.
 * Each source line has format: LABEL OP OPERAND * comment
 * Fields are separated by whitespace. Label starts in column 1 (non-space first char).
 */

export interface ParsedLine {
  lineNumber: number;
  raw: string;
  label: string | null;
  op: string | null;
  operand: string | null;
  comment: string | null;
}

export function parseLine(raw: string, lineNumber: number): ParsedLine {
  // Strip inline comment (anything after first unquoted *)
  // In MIXAL, * at start of line = full comment
  let text = raw;

  // Full comment line
  if (text.trimStart().startsWith('*')) {
    return { lineNumber, raw, label: null, op: null, operand: null, comment: text };
  }

  // Blank line
  if (text.trim() === '') {
    return { lineNumber, raw, label: null, op: null, operand: null, comment: null };
  }

  // MIXAL uses fixed-ish columns but we parse by whitespace for flexibility.
  // Format: [LABEL] OP [OPERAND] [comment...]
  // Label: starts in column 0 (non-space). If first char is space, no label.
  let label: string | null = null;
  let rest = text;

  if (text[0] !== ' ' && text[0] !== '\t') {
    // Label present
    const spaceIdx = text.search(/\s/);
    if (spaceIdx === -1) {
      label = text.trim();
      return { lineNumber, raw, label, op: null, operand: null, comment: null };
    }
    label = text.slice(0, spaceIdx);
    rest = text.slice(spaceIdx).trimStart();
  } else {
    rest = text.trimStart();
  }

  // Next token is the opcode
  const opMatch = rest.match(/^(\S+)(.*)/);
  if (!opMatch) {
    return { lineNumber, raw, label, op: null, operand: null, comment: null };
  }
  const op = opMatch[1].toUpperCase();
  rest = opMatch[2].trimStart();

  // Remainder: operand (first token) + optional comment
  // The operand ends at the first space not inside parens
  let operand: string | null = null;
  let comment: string | null = null;

  if (rest.length > 0) {
    // Find end of operand: first whitespace at paren depth 0
    let depth = 0;
    let i = 0;
    for (; i < rest.length; i++) {
      if (rest[i] === '(') depth++;
      else if (rest[i] === ')') depth--;
      else if (rest[i] === '=' && depth === 0) {
        // Literal constant: =W-value= - include until closing =
        i++;
        while (i < rest.length && rest[i] !== '=') i++;
        // include the closing =
      } else if (/\s/.test(rest[i]) && depth === 0) {
        break;
      }
    }
    operand = rest.slice(0, i) || null;
    comment = rest.slice(i).trim() || null;
  }

  return { lineNumber, raw, label, op, operand, comment };
}

export function parseSource(source: string): ParsedLine[] {
  return source.split('\n').map((line, i) => parseLine(line, i + 1));
}
