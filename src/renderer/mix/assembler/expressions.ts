/**
 * MIXAL W-value and expression evaluator.
 *
 * Expressions: number | symbol | *
 * Operators: + - * / // :
 * W-value: expr(F) | expr,expr(F) | ...
 * Literal constants: =W-value=
 */
import { AssemblerError } from './errors';

export type SymbolTable = Map<string, number>;

// Tokenizer
type Token =
  | { type: 'NUM'; value: number }
  | { type: 'SYM'; name: string }
  | { type: 'STAR' }
  | { type: 'OP'; op: string }
  | { type: 'LPAREN' }
  | { type: 'RPAREN' }
  | { type: 'COMMA' }
  | { type: 'EQ' };

function tokenize(s: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\d/.test(c)) {
      let num = '';
      while (i < s.length && /\d/.test(s[i])) num += s[i++];
      tokens.push({ type: 'NUM', value: parseInt(num, 10) });
    } else if (/[A-Za-z]/.test(c)) {
      let sym = '';
      while (i < s.length && /[A-Za-z0-9]/.test(s[i])) sym += s[i++];
      tokens.push({ type: 'SYM', name: sym.toUpperCase() });
    } else if (c === '*') {
      tokens.push({ type: 'STAR' });
      i++;
    } else if (c === '/' && s[i + 1] === '/') {
      tokens.push({ type: 'OP', op: '//' });
      i += 2;
    } else if ('+-/:'.includes(c)) {
      tokens.push({ type: 'OP', op: c });
      i++;
    } else if (c === '(') {
      tokens.push({ type: 'LPAREN' });
      i++;
    } else if (c === ')') {
      tokens.push({ type: 'RPAREN' });
      i++;
    } else if (c === ',') {
      tokens.push({ type: 'COMMA' });
      i++;
    } else if (c === '=') {
      tokens.push({ type: 'EQ' });
      i++;
    } else {
      i++; // skip unknown
    }
  }
  return tokens;
}

class Parser {
  private pos = 0;
  constructor(
    private tokens: Token[],
    private symbols: SymbolTable,
    private lc: number,
    private line: number,
  ) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private expect(type: string): Token {
    const t = this.consume();
    if (t?.type !== type) throw new AssemblerError(this.line, `Expected ${type}`);
    return t;
  }

  // atom: NUM | SYM | *
  private atom(): number {
    const t = this.peek();
    if (!t) throw new AssemblerError(this.line, 'Unexpected end of expression');
    if (t.type === 'NUM') { this.consume(); return t.value; }
    if (t.type === 'STAR') { this.consume(); return this.lc; }
    if (t.type === 'SYM') {
      this.consume();
      if (!this.symbols.has(t.name)) {
        throw new AssemblerError(this.line, `Undefined symbol: ${t.name}`);
      }
      return this.symbols.get(t.name)!;
    }
    throw new AssemblerError(this.line, `Unexpected token: ${JSON.stringify(t)}`);
  }

  // expression: [unary] atom { op atom }
  expression(): number {
    let result: number | undefined;
    // Optional leading unary sign
    const first = this.peek();
    let unary = 1;
    if (first?.type === 'OP' && (first.op === '+' || first.op === '-')) {
      this.consume();
      unary = first.op === '-' ? -1 : 1;
      result = unary * this.atom();
    } else {
      result = this.atom();
    }

    while (true) {
      const op = this.peek();
      if (!op || op.type !== 'OP') break;
      const opStr = op.op;
      this.consume();
      const right = this.atom();
      switch (opStr) {
        case '+': result += right; break;
        case '-': result -= right; break;
        case '*': result *= right; break;
        case '/': result = Math.trunc(result / right); break;
        case '//': {
          const MAX = 64 ** 5;
          result = Math.trunc((result * MAX) / right);
          break;
        }
        case ':': result = result * 8 + right; break;
        default: throw new AssemblerError(this.line, `Unknown operator: ${opStr}`);
      }
    }
    return result;
  }

  // field-spec: (expression)
  fieldSpec(): number | null {
    if (this.peek()?.type === 'LPAREN') {
      this.consume();
      const val = this.expression();
      this.expect('RPAREN');
      return val;
    }
    return null;
  }

  // W-value: expr [(F)] { , expr [(F)] }
  wValue(): number {
    let result = 0;
    const MAX = 64 ** 5;

    do {
      const val = this.expression();
      const fByte = this.fieldSpec();
      if (fByte !== null) {
        // Apply field spec
        const L = Math.floor(fByte / 8);
        const R = fByte % 8;
        const sign = val < 0 ? -1 : 1;
        const mag = Math.abs(val);
        // Store the magnitude portion in the specified field
        // This is a simplified W-value combination
        const wordMag = mag % MAX;
        // Clear the field in result and set it
        result = applyField(result, sign < 0, wordMag, L, R);
      } else {
        // Full word
        result = val;
      }

      if (this.peek()?.type === 'COMMA') {
        this.consume();
      } else {
        break;
      }
    } while (true);

    return result;
  }
}

// Apply a value to field L:R of an integer-encoded word
function applyField(word: number, negative: boolean, mag: number, L: number, R: number): number {
  const MAX = 64 ** 5;
  // We work with the word as an integer with sign encoded separately
  // For simplicity in W-values, use a straightforward approach:
  // Build the word bytes
  const bytes: number[] = [0, 0, 0, 0, 0];
  let wordAbs = Math.abs(word);
  for (let i = 4; i >= 0; i--) {
    bytes[i] = wordAbs % 64;
    wordAbs = Math.floor(wordAbs / 64);
  }
  let sign = word < 0;

  // Extract value bytes
  const valBytes: number[] = [0, 0, 0, 0, 0];
  let valAbs = mag;
  for (let i = 4; i >= 0; i--) {
    valBytes[i] = valAbs % 64;
    valAbs = Math.floor(valAbs / 64);
  }

  // Place bytes into field
  let vi = 4;
  for (let i = R; i >= L; i--) {
    if (i === 0) {
      sign = negative;
    } else {
      bytes[i - 1] = valBytes[vi];
      vi--;
    }
  }

  // Repack
  let result = 0;
  for (let i = 0; i < 5; i++) result = result * 64 + bytes[i];
  return sign ? -result : result;
}

export function evaluateExpression(
  expr: string,
  symbols: SymbolTable,
  lc: number,
  line: number,
): number {
  const tokens = tokenize(expr);
  const p = new Parser(tokens, symbols, lc, line);
  return p.expression();
}

export function evaluateWValue(
  expr: string,
  symbols: SymbolTable,
  lc: number,
  line: number,
): number {
  const tokens = tokenize(expr);
  const p = new Parser(tokens, symbols, lc, line);
  return p.wValue();
}

// Parse operand: ADDRESS,I(F) -> { address, index, field }
// address can be a W-value without parens at top level, index is after comma, field is in parens
export interface OperandParts {
  addressExpr: string;
  indexExpr: string | null;
  fieldExpr: string | null;
  isLiteral: boolean;
  literalExpr: string | null;
}

export function parseOperand(operand: string): OperandParts {
  // Literal constant: =W-value=
  if (operand.startsWith('=')) {
    const closing = operand.lastIndexOf('=');
    const literalExpr = operand.slice(1, closing);
    return { addressExpr: '', indexExpr: null, fieldExpr: null, isLiteral: true, literalExpr };
  }

  // Split: find comma (not inside parens), and paren group
  let depth = 0;
  let commaIdx = -1;
  let parenStart = -1;

  for (let i = 0; i < operand.length; i++) {
    if (operand[i] === '(') {
      if (depth === 0) parenStart = i;
      depth++;
    } else if (operand[i] === ')') {
      depth--;
    } else if (operand[i] === ',' && depth === 0) {
      commaIdx = i;
    }
  }

  let addressExpr = operand;
  let indexExpr: string | null = null;
  let fieldExpr: string | null = null;

  if (parenStart !== -1) {
    const parenEnd = operand.lastIndexOf(')');
    fieldExpr = operand.slice(parenStart + 1, parenEnd);
    addressExpr = operand.slice(0, parenStart);
  }

  if (commaIdx !== -1) {
    const beforeField = parenStart !== -1 ? operand.slice(0, parenStart) : addressExpr;
    const commaInAddr = beforeField.indexOf(',');
    if (commaInAddr !== -1) {
      indexExpr = beforeField.slice(commaInAddr + 1);
      addressExpr = beforeField.slice(0, commaInAddr);
    }
  }

  return { addressExpr, indexExpr, fieldExpr, isLiteral: false, literalExpr: null };
}
