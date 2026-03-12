/**
 * Two-pass MIXAL assembler.
 * Pass 1: build symbol table, compute location counter
 * Pass 2: generate code
 */
import { AssembledProgram, AssemblyError, ListingLine, MixWord } from '../types';
import { ParsedLine, parseSource } from './parser';
import { AssemblerError } from './errors';
import {
  evaluateExpression, evaluateWValue, parseOperand, SymbolTable,
} from './expressions';
import { intToWord, encodeInstruction, alfToWord, fieldSpecToByte } from '../memory';

// Opcode table: mnemonic -> { opcode (C), defaultField }
interface OpcodeInfo {
  c: number;
  f: number | null; // null means F comes from operand
}

const OPCODES: Record<string, OpcodeInfo> = {
  NOP:  { c: 0,  f: 0 },
  ADD:  { c: 1,  f: 5 },
  SUB:  { c: 2,  f: 5 },
  MUL:  { c: 3,  f: 5 },
  DIV:  { c: 4,  f: 5 },
  NUM:  { c: 5,  f: 0 },
  CHAR: { c: 5,  f: 1 },
  HLT:  { c: 5,  f: 2 },
  SLA:  { c: 6,  f: 0 },
  SRA:  { c: 6,  f: 1 },
  SLAX: { c: 6,  f: 2 },
  SRAX: { c: 6,  f: 3 },
  SLC:  { c: 6,  f: 4 },
  SRC:  { c: 6,  f: 5 },
  MOVE: { c: 7,  f: null },
  LDA:  { c: 8,  f: 5 },
  LD1:  { c: 9,  f: 5 },
  LD2:  { c: 10, f: 5 },
  LD3:  { c: 11, f: 5 },
  LD4:  { c: 12, f: 5 },
  LD5:  { c: 13, f: 5 },
  LD6:  { c: 14, f: 5 },
  LDX:  { c: 15, f: 5 },
  LDAN: { c: 16, f: 5 },
  LD1N: { c: 17, f: 5 },
  LD2N: { c: 18, f: 5 },
  LD3N: { c: 19, f: 5 },
  LD4N: { c: 20, f: 5 },
  LD5N: { c: 21, f: 5 },
  LD6N: { c: 22, f: 5 },
  LDXN: { c: 23, f: 5 },
  STA:  { c: 24, f: 5 },
  ST1:  { c: 25, f: 5 },
  ST2:  { c: 26, f: 5 },
  ST3:  { c: 27, f: 5 },
  ST4:  { c: 28, f: 5 },
  ST5:  { c: 29, f: 5 },
  ST6:  { c: 30, f: 5 },
  STX:  { c: 31, f: 5 },
  STJ:  { c: 32, f: 2 },
  STZ:  { c: 33, f: 5 },
  JBUS: { c: 34, f: null },
  IOC:  { c: 35, f: null },
  IN:   { c: 36, f: null },
  OUT:  { c: 37, f: null },
  JRED: { c: 38, f: null },
  JMP:  { c: 39, f: 0 },
  JSJ:  { c: 39, f: 1 },
  JOV:  { c: 39, f: 2 },
  JNOV: { c: 39, f: 3 },
  JL:   { c: 39, f: 4 },
  JE:   { c: 39, f: 5 },
  JG:   { c: 39, f: 6 },
  JGE:  { c: 39, f: 7 },
  JNE:  { c: 39, f: 8 },
  JLE:  { c: 39, f: 9 },
  JAN:  { c: 40, f: 0 },
  JAZ:  { c: 40, f: 1 },
  JAP:  { c: 40, f: 2 },
  JANN: { c: 40, f: 3 },
  JANZ: { c: 40, f: 4 },
  JANP: { c: 40, f: 5 },
  J1N:  { c: 41, f: 0 },
  J1Z:  { c: 41, f: 1 },
  J1P:  { c: 41, f: 2 },
  J1NN: { c: 41, f: 3 },
  J1NZ: { c: 41, f: 4 },
  J1NP: { c: 41, f: 5 },
  J2N:  { c: 42, f: 0 },
  J2Z:  { c: 42, f: 1 },
  J2P:  { c: 42, f: 2 },
  J2NN: { c: 42, f: 3 },
  J2NZ: { c: 42, f: 4 },
  J2NP: { c: 42, f: 5 },
  J3N:  { c: 43, f: 0 },
  J3Z:  { c: 43, f: 1 },
  J3P:  { c: 43, f: 2 },
  J3NN: { c: 43, f: 3 },
  J3NZ: { c: 43, f: 4 },
  J3NP: { c: 43, f: 5 },
  J4N:  { c: 44, f: 0 },
  J4Z:  { c: 44, f: 1 },
  J4P:  { c: 44, f: 2 },
  J4NN: { c: 44, f: 3 },
  J4NZ: { c: 44, f: 4 },
  J4NP: { c: 44, f: 5 },
  J5N:  { c: 45, f: 0 },
  J5Z:  { c: 45, f: 1 },
  J5P:  { c: 45, f: 2 },
  J5NN: { c: 45, f: 3 },
  J5NZ: { c: 45, f: 4 },
  J5NP: { c: 45, f: 5 },
  J6N:  { c: 46, f: 0 },
  J6Z:  { c: 46, f: 1 },
  J6P:  { c: 46, f: 2 },
  J6NN: { c: 46, f: 3 },
  J6NZ: { c: 46, f: 4 },
  J6NP: { c: 46, f: 5 },
  JXN:  { c: 47, f: 0 },
  JXZ:  { c: 47, f: 1 },
  JXP:  { c: 47, f: 2 },
  JXNN: { c: 47, f: 3 },
  JXNZ: { c: 47, f: 4 },
  JXNP: { c: 47, f: 5 },
  INCA: { c: 48, f: 0 },
  DECA: { c: 48, f: 1 },
  ENTA: { c: 48, f: 2 },
  ENNA: { c: 48, f: 3 },
  INC1: { c: 49, f: 0 },
  DEC1: { c: 49, f: 1 },
  ENT1: { c: 49, f: 2 },
  ENN1: { c: 49, f: 3 },
  INC2: { c: 50, f: 0 },
  DEC2: { c: 50, f: 1 },
  ENT2: { c: 50, f: 2 },
  ENN2: { c: 50, f: 3 },
  INC3: { c: 51, f: 0 },
  DEC3: { c: 51, f: 1 },
  ENT3: { c: 51, f: 2 },
  ENN3: { c: 51, f: 3 },
  INC4: { c: 52, f: 0 },
  DEC4: { c: 52, f: 1 },
  ENT4: { c: 52, f: 2 },
  ENN4: { c: 52, f: 3 },
  INC5: { c: 53, f: 0 },
  DEC5: { c: 53, f: 1 },
  ENT5: { c: 53, f: 2 },
  ENN5: { c: 53, f: 3 },
  INC6: { c: 54, f: 0 },
  DEC6: { c: 54, f: 1 },
  ENT6: { c: 54, f: 2 },
  ENN6: { c: 54, f: 3 },
  INCX: { c: 55, f: 0 },
  DECX: { c: 55, f: 1 },
  ENTX: { c: 55, f: 2 },
  ENNX: { c: 55, f: 3 },
  CMPA: { c: 56, f: 5 },
  CMP1: { c: 57, f: 5 },
  CMP2: { c: 58, f: 5 },
  CMP3: { c: 59, f: 5 },
  CMP4: { c: 60, f: 5 },
  CMP5: { c: 61, f: 5 },
  CMP6: { c: 62, f: 5 },
  CMPX: { c: 63, f: 5 },
};

const DIRECTIVES = new Set(['EQU', 'ORIG', 'CON', 'ALF', 'END']);

function isLocalSymbol(s: string): boolean {
  return /^[1-9][HBF]?$/.test(s) || /^[1-9]H$/.test(s);
}

function isLocalDef(s: string): boolean {
  return /^[1-9]H$/.test(s);
}

export function assemble(source: string): { program: AssembledProgram; errors: AssemblyError[] } {
  const lines = parseSource(source);
  const errors: AssemblyError[] = [];
  const symbols: SymbolTable = new Map();

  // Local symbol tables: digit -> list of LC values where defined
  const localDefs: Map<number, number[]> = new Map();
  for (let i = 1; i <= 9; i++) localDefs.set(i, []);

  // Literals collected during pass 1: =expr= -> assigned address
  const literals: Map<string, number> = new Map();

  // ── Pass 1: symbol table ──────────────────────────────────────────────────
  let lc = 0;
  let endFound = false;

  for (const line of lines) {
    if (!line.op) {
      if (line.label) {
        // Label with no op: define label at current LC
        symbols.set(line.label, lc);
      }
      continue;
    }

    const op = line.op.toUpperCase();

    if (op === 'END') {
      endFound = true;
      // Assign addresses for literals at end
      if (line.label) symbols.set(line.label, lc);
      // Assign literal addresses
      for (const lit of literals.keys()) {
        literals.set(lit, lc++);
      }
      break;
    }

    if (op === 'EQU') {
      if (line.label) {
        try {
          const val = evaluateWValue(line.operand ?? '0', symbols, lc, line.lineNumber);
          if (isLocalDef(line.label)) {
            const digit = parseInt(line.label[0]);
            localDefs.get(digit)!.push(val);
          } else {
            symbols.set(line.label, val);
          }
        } catch (e) {
          if (e instanceof AssemblerError) errors.push(e.toAssemblyError());
        }
      }
      continue;
    }

    if (op === 'ORIG') {
      if (line.label) symbols.set(line.label, lc);
      try {
        lc = evaluateWValue(line.operand ?? '0', symbols, lc, line.lineNumber);
      } catch (e) {
        if (e instanceof AssemblerError) errors.push(e.toAssemblyError());
      }
      continue;
    }

    if (line.label) {
      if (isLocalDef(line.label)) {
        const digit = parseInt(line.label[0]);
        localDefs.get(digit)!.push(lc);
      } else {
        symbols.set(line.label, lc);
      }
    }

    // Collect literals in operand
    if (line.operand) {
      const litMatch = line.operand.match(/=([^=]+)=/g);
      if (litMatch) {
        for (const lit of litMatch) {
          if (!literals.has(lit)) literals.set(lit, -1); // address TBD
        }
      }
    }

    if (DIRECTIVES.has(op) || op === 'CON' || op === 'ALF') {
      lc++;
    } else if (OPCODES[op]) {
      lc++;
    }
  }

  // ── Pass 2: code generation ───────────────────────────────────────────────
  const words: Map<number, MixWord> = new Map();
  const listing: ListingLine[] = [];
  let lc2 = 0;
  let startAddress = 0;
  let endFound2 = false;

  // Track local symbol usage for forward/backward references
  const localDefCounts: Map<number, number> = new Map();
  for (let i = 1; i <= 9; i++) localDefCounts.set(i, 0);

  // Rebuild local defs counter for pass 2
  const localDefIdx: Map<number, number> = new Map();
  for (let i = 1; i <= 9; i++) localDefIdx.set(i, 0);
  const localRefCounts: Map<number, number> = new Map();
  for (let i = 1; i <= 9; i++) localRefCounts.set(i, 0);

  // For pass 2, resolve local symbols using position in code
  // We need a different approach: track current lc and use localDefs
  const localLcAtDef: Map<number, number[]> = localDefs;

  function resolveSymbol(name: string, currentLc: number): number {
    // Local backward reference: nB
    const bMatch = name.match(/^([1-9])B$/);
    if (bMatch) {
      const digit = parseInt(bMatch[1]);
      const defs = localLcAtDef.get(digit) ?? [];
      // Find the largest LC less than currentLc
      let best = -1;
      for (const d of defs) {
        if (d <= currentLc && d > best) best = d;
      }
      if (best === -1) throw new AssemblerError(0, `No backward definition for ${name}`);
      return best;
    }
    // Local forward reference: nF
    const fMatch = name.match(/^([1-9])F$/);
    if (fMatch) {
      const digit = parseInt(fMatch[1]);
      const defs = localLcAtDef.get(digit) ?? [];
      const next = defs.find(d => d > currentLc);
      if (next === undefined) throw new AssemblerError(0, `No forward definition for ${name}`);
      return next;
    }
    if (!symbols.has(name)) throw new AssemblerError(0, `Undefined symbol: ${name}`);
    return symbols.get(name)!;
  }

  // Extended symbol resolver for expressions
  function makeSymTable(currentLc: number): SymbolTable {
    // Create a proxy-like map that resolves local symbols on demand
    const extSymbols = new Map(symbols);
    // We can't easily proxy Map, so we'll patch the evaluator calls instead
    return extSymbols;
  }

  function evalExprWithLocals(expr: string, currentLc: number): number {
    // Pre-resolve local symbols in expression
    const resolved = expr.replace(/[1-9][BF]/g, (match) => {
      try { return String(resolveSymbol(match, currentLc)); }
      catch { return match; }
    });
    return evaluateExpression(resolved, symbols, currentLc, 0);
  }

  function evalWValueWithLocals(expr: string, currentLc: number): number {
    const resolved = expr.replace(/[1-9][BF]/g, (match) => {
      try { return String(resolveSymbol(match, currentLc)); }
      catch { return match; }
    });
    return evaluateWValue(resolved, symbols, currentLc, 0);
  }

  for (const line of lines) {
    if (endFound2) break;

    const isInstruction = !!(line.op && OPCODES[line.op.toUpperCase()]);
    let address: number | null = null;
    let word: MixWord | null = null;

    if (!line.op) {
      listing.push({
        sourceLine: line.lineNumber,
        address: null,
        word: null,
        sourceText: line.raw,
        isInstruction: false,
      });
      continue;
    }

    const op = line.op.toUpperCase();

    if (op === 'END') {
      endFound2 = true;
      try {
        startAddress = line.operand
          ? evalWValueWithLocals(line.operand, lc2)
          : 0;
      } catch (e) {
        if (e instanceof AssemblerError)
          errors.push({ ...e.toAssemblyError(), line: line.lineNumber });
      }

      // Emit literal constants
      for (const [litStr, litAddr] of literals) {
        if (litAddr < 0) continue;
        const litExpr = litStr.slice(1, litStr.length - 1);
        try {
          const val = evalWValueWithLocals(litExpr, litAddr);
          words.set(litAddr, intToWord(val));
        } catch {}
      }

      listing.push({
        sourceLine: line.lineNumber,
        address: null,
        word: null,
        sourceText: line.raw,
        isInstruction: false,
      });
      break;
    }

    if (op === 'EQU') {
      listing.push({
        sourceLine: line.lineNumber,
        address: null,
        word: null,
        sourceText: line.raw,
        isInstruction: false,
      });
      continue;
    }

    if (op === 'ORIG') {
      try {
        lc2 = evalWValueWithLocals(line.operand ?? '0', lc2);
      } catch (e) {
        if (e instanceof AssemblerError)
          errors.push({ ...e.toAssemblyError(), line: line.lineNumber });
      }
      listing.push({
        sourceLine: line.lineNumber,
        address: null,
        word: null,
        sourceText: line.raw,
        isInstruction: false,
      });
      continue;
    }

    if (op === 'CON') {
      address = lc2;
      try {
        const val = evalWValueWithLocals(line.operand ?? '0', lc2);
        word = intToWord(val);
        words.set(lc2, word);
      } catch (e) {
        if (e instanceof AssemblerError)
          errors.push({ ...e.toAssemblyError(), line: line.lineNumber });
      }
      lc2++;
      listing.push({ sourceLine: line.lineNumber, address, word, sourceText: line.raw, isInstruction: false });
      continue;
    }

    if (op === 'ALF') {
      address = lc2;
      const alfStr = (line.operand ?? '').replace(/^"(.*)"$/, '$1');
      word = alfToWord(alfStr);
      words.set(lc2, word);
      lc2++;
      listing.push({ sourceLine: line.lineNumber, address, word, sourceText: line.raw, isInstruction: false });
      continue;
    }

    // Regular instruction
    const opcodeInfo = OPCODES[op];
    if (!opcodeInfo) {
      errors.push({ line: line.lineNumber, column: null, message: `Unknown opcode: ${op}`, severity: 'error' });
      listing.push({ sourceLine: line.lineNumber, address: null, word: null, sourceText: line.raw, isInstruction: false });
      continue;
    }

    address = lc2;
    const operand = line.operand ?? '0';

    try {
      const parts = parseOperand(operand);

      let addrVal = 0;
      let indexVal = 0;
      let fieldVal = opcodeInfo.f ?? 5;

      if (parts.isLiteral && parts.literalExpr) {
        // Literal: find its assigned address
        const litKey = `=${parts.literalExpr}=`;
        addrVal = literals.get(litKey) ?? 0;
      } else if (parts.addressExpr) {
        addrVal = evalExprWithLocals(parts.addressExpr, lc2);
      }

      if (parts.indexExpr) {
        indexVal = evalExprWithLocals(parts.indexExpr, lc2);
      }

      if (parts.fieldExpr !== null) {
        fieldVal = evalExprWithLocals(parts.fieldExpr, lc2);
      }

      word = encodeInstruction(addrVal, indexVal, fieldVal, opcodeInfo.c);
      words.set(lc2, word);
    } catch (e) {
      if (e instanceof AssemblerError)
        errors.push({ ...e.toAssemblyError(), line: line.lineNumber });
      else if (e instanceof Error)
        errors.push({ line: line.lineNumber, column: null, message: e.message, severity: 'error' });
      word = encodeInstruction(0, 0, 0, opcodeInfo.c);
      words.set(lc2, word);
    }

    lc2++;
    listing.push({ sourceLine: line.lineNumber, address, word, sourceText: line.raw, isInstruction: true });
  }

  return {
    program: { words, startAddress, listing, symbols },
    errors,
  };
}
