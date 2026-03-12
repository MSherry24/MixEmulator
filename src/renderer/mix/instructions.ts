/**
 * MIX instruction execution.
 * Each instruction handler receives the machine and decoded instruction fields.
 * Reference: Knuth, TAOCP Vol.1, Section 1.3.1
 */
import { MixWord, MixIndex, Sign } from './types';
import { MixMachine } from './machine';
import {
  wordToInt, indexToInt, intToWord, intToIndex, intToJ,
  fieldSpecFromByte, getField, setField, cloneWord,
  zeroWord, zeroIndex, MEMORY_SIZE,
} from './memory';

interface DecodedInstr {
  sign: Sign;
  address: number;
  index: number;
  field: number;
  opcode: number;
}

type Handler = (m: MixMachine, instr: DecodedInstr) => void;

function ea(m: MixMachine, instr: DecodedInstr): number {
  return m.effectiveAddress(instr.address, instr.index);
}

// ── Load operations ──────────────────────────────────────────────────────────

function makeLd(reg: 'A' | 'X' | 1 | 2 | 3 | 4 | 5 | 6, negate: boolean): Handler {
  return (m, instr) => {
    const addr = ea(m, instr);
    const spec = fieldSpecFromByte(instr.field);
    const val = getField(m.memory[addr] ?? zeroWord(), spec);
    if (negate) val.sign = val.sign === '-' ? '+' : '-';
    if (reg === 'A') {
      m.rA = val;
    } else if (reg === 'X') {
      m.rX = val;
    } else {
      m.rI[reg - 1] = { sign: val.sign, bytes: [val.bytes[3], val.bytes[4]] };
    }
    m.cycles += 2;
  };
}

// ── Store operations ─────────────────────────────────────────────────────────

function makeSt(reg: 'A' | 'X' | 1 | 2 | 3 | 4 | 5 | 6 | 'J' | 'Z'): Handler {
  return (m, instr) => {
    const addr = ea(m, instr);
    const spec = fieldSpecFromByte(instr.field);
    let value: MixWord;
    if (reg === 'A') {
      value = cloneWord(m.rA);
    } else if (reg === 'X') {
      value = cloneWord(m.rX);
    } else if (reg === 'J') {
      value = { sign: '+', bytes: [0, 0, 0, m.rJ.bytes[0], m.rJ.bytes[1]] };
    } else if (reg === 'Z') {
      value = zeroWord();
    } else {
      const ri = m.rI[reg - 1];
      value = { sign: ri.sign, bytes: [0, 0, 0, ri.bytes[0], ri.bytes[1]] };
    }
    m.memory[addr] = setField(m.memory[addr] ?? zeroWord(), value, spec);
    m.cycles += 2;
  };
}

// ── Arithmetic ───────────────────────────────────────────────────────────────

function handleAdd(m: MixMachine, instr: DecodedInstr) {
  const addr = ea(m, instr);
  const spec = fieldSpecFromByte(instr.field);
  const v = wordToInt(getField(m.memory[addr] ?? zeroWord(), spec));
  const a = wordToInt(m.rA);
  const sum = a + v;
  const MAX = 64 ** 5;
  if (Math.abs(sum) >= MAX) m.overflow = true;
  m.rA = intToWord(sum % MAX === 0 && sum !== 0 ? (sum < 0 ? -(MAX - 1) : MAX - 1) : sum % MAX);
  // Preserve sign on zero
  if (sum === 0) m.rA.sign = '+';
  m.cycles += 2;
}

function handleSub(m: MixMachine, instr: DecodedInstr) {
  const addr = ea(m, instr);
  const spec = fieldSpecFromByte(instr.field);
  const v = wordToInt(getField(m.memory[addr] ?? zeroWord(), spec));
  const a = wordToInt(m.rA);
  const diff = a - v;
  const MAX = 64 ** 5;
  if (Math.abs(diff) >= MAX) m.overflow = true;
  m.rA = intToWord(diff % MAX);
  if (diff === 0) m.rA.sign = '+';
  m.cycles += 2;
}

function handleMul(m: MixMachine, instr: DecodedInstr) {
  const addr = ea(m, instr);
  const spec = fieldSpecFromByte(instr.field);
  const v = wordToInt(getField(m.memory[addr] ?? zeroWord(), spec));
  const a = wordToInt(m.rA);
  const product = a * v;
  const MAX = 64 ** 5;
  const sign: Sign = product < 0 ? '-' : '+';
  const mag = Math.abs(product);
  const hi = Math.floor(mag / MAX);
  const lo = mag % MAX;
  m.rA = intToWord(product < 0 ? -hi : hi);
  m.rA.sign = sign;
  m.rX = intToWord(lo);
  m.rX.sign = sign;
  m.cycles += 10;
}

function handleDiv(m: MixMachine, instr: DecodedInstr) {
  const addr = ea(m, instr);
  const spec = fieldSpecFromByte(instr.field);
  const v = wordToInt(getField(m.memory[addr] ?? zeroWord(), spec));
  if (v === 0) {
    m.overflow = true;
    m.cycles += 12;
    return;
  }
  const MAX = 64 ** 5;
  const aSign: Sign = m.rA.sign;
  const aAbs = Math.abs(wordToInt(m.rA));
  const xAbs = Math.abs(wordToInt(m.rX));
  const dividend = aAbs * MAX + xAbs;
  const vAbs = Math.abs(v);
  if (Math.floor(dividend / vAbs) >= MAX) {
    m.overflow = true;
    m.cycles += 12;
    return;
  }
  const quotient = Math.trunc(dividend / vAbs);
  const remainder = dividend % vAbs;
  const resultSign: Sign = (aSign === '-') !== (v < 0) ? '-' : '+';
  m.rA = intToWord(quotient);
  m.rA.sign = resultSign;
  m.rX = intToWord(remainder);
  m.rX.sign = aSign;
  m.cycles += 12;
}

// ── Address transfers ────────────────────────────────────────────────────────

function makeEnt(reg: 'A' | 'X' | 1 | 2 | 3 | 4 | 5 | 6, negate: boolean): Handler {
  return (m, instr) => {
    let v = ea(m, instr);
    if (negate) v = -v;
    if (reg === 'A') {
      m.rA = intToWord(v);
      if (instr.address === 0 && !negate) m.rA.sign = instr.sign;
    } else if (reg === 'X') {
      m.rX = intToWord(v);
      if (instr.address === 0 && !negate) m.rX.sign = instr.sign;
    } else {
      m.rI[reg - 1] = intToIndex(v);
      if (instr.address === 0 && !negate) m.rI[reg - 1].sign = instr.sign;
    }
    m.cycles += 1;
  };
}

function makeInc(reg: 'A' | 'X' | 1 | 2 | 3 | 4 | 5 | 6, sub: boolean): Handler {
  return (m, instr) => {
    const v = ea(m, instr) * (sub ? -1 : 1);
    const MAX = 64 ** 5;
    if (reg === 'A') {
      const sum = wordToInt(m.rA) + v;
      if (Math.abs(sum) >= MAX) m.overflow = true;
      m.rA = intToWord(sum % MAX);
    } else if (reg === 'X') {
      const sum = wordToInt(m.rX) + v;
      if (Math.abs(sum) >= MAX) m.overflow = true;
      m.rX = intToWord(sum % MAX);
    } else {
      const sum = indexToInt(m.rI[reg - 1]) + v;
      m.rI[reg - 1] = intToIndex(sum);
    }
    m.cycles += 1;
  };
}

// ── Comparison ───────────────────────────────────────────────────────────────

function makeCmp(reg: 'A' | 'X' | 1 | 2 | 3 | 4 | 5 | 6): Handler {
  return (m, instr) => {
    const addr = ea(m, instr);
    const spec = fieldSpecFromByte(instr.field);
    const memVal = wordToInt(getField(m.memory[addr] ?? zeroWord(), spec));
    let regVal: number;
    if (reg === 'A') regVal = wordToInt(getField(m.rA, spec));
    else if (reg === 'X') regVal = wordToInt(getField(m.rX, spec));
    else {
      const ri = m.rI[reg - 1];
      const riWord: MixWord = { sign: ri.sign, bytes: [0, 0, 0, ri.bytes[0], ri.bytes[1]] };
      regVal = wordToInt(getField(riWord, spec));
    }
    if (regVal < memVal) m.comparison = 'LESS';
    else if (regVal > memVal) m.comparison = 'GREATER';
    else m.comparison = 'EQUAL';
    m.cycles += 2;
  };
}

// ── Jump operations ──────────────────────────────────────────────────────────

function saveJ(m: MixMachine) {
  m.rJ = intToJ(m.pc);
}

function jump(m: MixMachine, addr: number) {
  m.pc = addr;
  m.cycles += 1;
}

function handleJmp(m: MixMachine, instr: DecodedInstr) {
  const addr = ea(m, instr);
  switch (instr.field) {
    case 0: saveJ(m); jump(m, addr); break;          // JMP
    case 1: jump(m, addr); break;                    // JSJ (no save)
    case 2: if (m.overflow) { m.overflow = false; saveJ(m); jump(m, addr); } break; // JOV
    case 3: if (!m.overflow) { saveJ(m); jump(m, addr); } else { m.overflow = false; } break; // JNOV
    case 4: if (m.comparison === 'LESS') { saveJ(m); jump(m, addr); } break;
    case 5: if (m.comparison === 'EQUAL') { saveJ(m); jump(m, addr); } break;
    case 6: if (m.comparison === 'GREATER') { saveJ(m); jump(m, addr); } break;
    case 7: if (m.comparison !== 'LESS') { saveJ(m); jump(m, addr); } break;
    case 8: if (m.comparison !== 'EQUAL') { saveJ(m); jump(m, addr); } break;
    case 9: if (m.comparison !== 'GREATER') { saveJ(m); jump(m, addr); } break;
  }
}

function makeJReg(getVal: (m: MixMachine) => number): Handler {
  return (m, instr) => {
    const addr = ea(m, instr);
    const v = getVal(m);
    let doJump = false;
    switch (instr.field) {
      case 0: doJump = v < 0; break;   // JAN/JXN/JiN
      case 1: doJump = v === 0; break; // JAZ/JXZ/JiZ
      case 2: doJump = v > 0; break;   // JAP/JXP/JiP
      case 3: doJump = v >= 0; break;  // JANN/JXNN/JiNN
      case 4: doJump = v !== 0; break; // JANZ/JXNZ/JiNZ
      case 5: doJump = v <= 0; break;  // JANP/JXNP/JiNP
    }
    if (doJump) { saveJ(m); jump(m, addr); }
    else m.cycles += 1;
  };
}

// ── Shift operations ─────────────────────────────────────────────────────────

function handleShift(m: MixMachine, instr: DecodedInstr) {
  const n = ea(m, instr);
  const ax = [
    m.rA.bytes[0], m.rA.bytes[1], m.rA.bytes[2], m.rA.bytes[3], m.rA.bytes[4],
    m.rX.bytes[0], m.rX.bytes[1], m.rX.bytes[2], m.rX.bytes[3], m.rX.bytes[4],
  ];

  switch (instr.field) {
    case 0: { // SLA
      const shifted = [...ax.slice(0, 5)];
      for (let i = 0; i < 5; i++) m.rA.bytes[i] = i + n < 5 ? shifted[i + n] : 0;
      break;
    }
    case 1: { // SRA
      const shifted = [...ax.slice(0, 5)];
      for (let i = 4; i >= 0; i--) m.rA.bytes[i] = i - n >= 0 ? shifted[i - n] : 0;
      break;
    }
    case 2: { // SLAX
      for (let i = 0; i < 10; i++) ax[i] = i + n < 10 ? ax[i + n] : 0;
      m.rA.bytes = ax.slice(0, 5) as MixWord['bytes'];
      m.rX.bytes = ax.slice(5, 10) as MixWord['bytes'];
      break;
    }
    case 3: { // SRAX
      for (let i = 9; i >= 0; i--) ax[i] = i - n >= 0 ? ax[i - n] : 0;
      m.rA.bytes = ax.slice(0, 5) as MixWord['bytes'];
      m.rX.bytes = ax.slice(5, 10) as MixWord['bytes'];
      break;
    }
    case 4: { // SLC (circular left)
      const shift = n % 10;
      const rotated = [...ax.slice(shift), ...ax.slice(0, shift)];
      m.rA.bytes = rotated.slice(0, 5) as MixWord['bytes'];
      m.rX.bytes = rotated.slice(5, 10) as MixWord['bytes'];
      break;
    }
    case 5: { // SRC (circular right)
      const shift = ((10 - (n % 10)) % 10);
      const rotated = [...ax.slice(shift), ...ax.slice(0, shift)];
      m.rA.bytes = rotated.slice(0, 5) as MixWord['bytes'];
      m.rX.bytes = rotated.slice(5, 10) as MixWord['bytes'];
      break;
    }
  }
  m.cycles += 2;
}

// ── MOVE ─────────────────────────────────────────────────────────────────────

function handleMove(m: MixMachine, instr: DecodedInstr) {
  const from = ea(m, instr);
  const to = indexToInt(m.rI[0]); // I1
  const count = instr.field;
  for (let i = 0; i < count; i++) {
    m.memory[to + i] = cloneWord(m.memory[from + i] ?? zeroWord());
  }
  m.rI[0] = intToIndex(to + count);
  m.cycles += 1 + 2 * count;
}

// ── I/O (stubs) ──────────────────────────────────────────────────────────────

function handleIn(m: MixMachine, _instr: DecodedInstr) {
  // I/O not implemented - treated as NOP
  m.cycles += 1;
}

function handleOut(m: MixMachine, _instr: DecodedInstr) {
  m.cycles += 1;
}

function handleIoc(m: MixMachine, _instr: DecodedInstr) {
  m.cycles += 1;
}

function handleJred(m: MixMachine, _instr: DecodedInstr) {
  m.cycles += 1;
}

function handleJbus(m: MixMachine, _instr: DecodedInstr) {
  m.cycles += 1;
}

// ── CHAR / NUM ───────────────────────────────────────────────────────────────

function handleConvert(m: MixMachine, instr: DecodedInstr) {
  if (instr.field === 0) {
    // NUM: convert character code in rA+rX to numeric in rA
    const digits = [
      m.rA.bytes[0], m.rA.bytes[1], m.rA.bytes[2], m.rA.bytes[3], m.rA.bytes[4],
      m.rX.bytes[0], m.rX.bytes[1], m.rX.bytes[2], m.rX.bytes[3], m.rX.bytes[4],
    ];
    let n = 0;
    for (const d of digits) n = n * 10 + (d % 10);
    const MAX = 64 ** 5;
    m.rA = intToWord(n % MAX);
    m.rA.sign = m.rA.sign; // preserve
  } else if (instr.field === 1) {
    // CHAR: convert numeric in rA to character codes in rA+rX
    let n = Math.abs(wordToInt(m.rA));
    const digits: number[] = [];
    for (let i = 0; i < 10; i++) {
      digits.unshift(30 + (n % 10)); // 30 = MIX char code for '0'
      n = Math.floor(n / 10);
    }
    m.rA.bytes = digits.slice(0, 5) as MixWord['bytes'];
    m.rX.bytes = digits.slice(5, 10) as MixWord['bytes'];
  } else if (instr.field === 2) {
    // HLT
    m.halted = true;
  }
  m.cycles += 10;
}

// ── Special ──────────────────────────────────────────────────────────────────

function handleNop(m: MixMachine, _instr: DecodedInstr) {
  m.cycles += 1;
}

// ── Dispatch table ───────────────────────────────────────────────────────────

const DISPATCH: Handler[] = new Array(64).fill(handleNop);

// NOP
DISPATCH[0] = handleNop;

// ADD, SUB, MUL, DIV
DISPATCH[1] = handleAdd;
DISPATCH[2] = handleSub;
DISPATCH[3] = handleMul;
DISPATCH[4] = handleDiv;

// Special (NUM, CHAR, HLT)
DISPATCH[5] = handleConvert;

// SHIFT
DISPATCH[6] = handleShift;

// MOVE
DISPATCH[7] = handleMove;

// LDA, LD1-LD6, LDX
DISPATCH[8]  = makeLd('A', false);
DISPATCH[9]  = makeLd(1, false);
DISPATCH[10] = makeLd(2, false);
DISPATCH[11] = makeLd(3, false);
DISPATCH[12] = makeLd(4, false);
DISPATCH[13] = makeLd(5, false);
DISPATCH[14] = makeLd(6, false);
DISPATCH[15] = makeLd('X', false);

// LDAN, LD1N-LD6N, LDXN
DISPATCH[16] = makeLd('A', true);
DISPATCH[17] = makeLd(1, true);
DISPATCH[18] = makeLd(2, true);
DISPATCH[19] = makeLd(3, true);
DISPATCH[20] = makeLd(4, true);
DISPATCH[21] = makeLd(5, true);
DISPATCH[22] = makeLd(6, true);
DISPATCH[23] = makeLd('X', true);

// STA, ST1-ST6, STX, STJ, STZ
DISPATCH[24] = makeSt('A');
DISPATCH[25] = makeSt(1);
DISPATCH[26] = makeSt(2);
DISPATCH[27] = makeSt(3);
DISPATCH[28] = makeSt(4);
DISPATCH[29] = makeSt(5);
DISPATCH[30] = makeSt(6);
DISPATCH[31] = makeSt('X');
DISPATCH[32] = makeSt('J');
DISPATCH[33] = makeSt('Z');

// JBUS
DISPATCH[34] = handleJbus;

// IOC
DISPATCH[35] = handleIoc;

// IN
DISPATCH[36] = handleIn;

// OUT
DISPATCH[37] = handleOut;

// JRED
DISPATCH[38] = handleJred;

// JMP group
DISPATCH[39] = handleJmp;

// JAN, JAZ, JAP, JANN, JANZ, JANP
DISPATCH[40] = makeJReg(m => wordToInt(m.rA));

// JXN, JXZ, JXP, JXNN, JXNZ, JXNP
DISPATCH[47] = makeJReg(m => wordToInt(m.rX));

// J1N-J6N etc.
DISPATCH[41] = makeJReg(m => indexToInt(m.rI[0]));
DISPATCH[42] = makeJReg(m => indexToInt(m.rI[1]));
DISPATCH[43] = makeJReg(m => indexToInt(m.rI[2]));
DISPATCH[44] = makeJReg(m => indexToInt(m.rI[3]));
DISPATCH[45] = makeJReg(m => indexToInt(m.rI[4]));
DISPATCH[46] = makeJReg(m => indexToInt(m.rI[5]));

// ENTA, ENNA, INCA, DECA (C=48, F=2,3,0,1)
DISPATCH[48] = (m, instr) => {
  if (instr.field === 0) makeInc('A', false)(m, instr);
  else if (instr.field === 1) makeInc('A', true)(m, instr);
  else if (instr.field === 2) makeEnt('A', false)(m, instr);
  else if (instr.field === 3) makeEnt('A', true)(m, instr);
};

// ENT1-ENT6 etc. (C=49-54)
for (let i = 1; i <= 6; i++) {
  const reg = i as 1 | 2 | 3 | 4 | 5 | 6;
  DISPATCH[48 + i] = (m, instr) => {
    if (instr.field === 0) makeInc(reg, false)(m, instr);
    else if (instr.field === 1) makeInc(reg, true)(m, instr);
    else if (instr.field === 2) makeEnt(reg, false)(m, instr);
    else if (instr.field === 3) makeEnt(reg, true)(m, instr);
  };
}

// ENTX, ENNX, INCX, DECX (C=55)
DISPATCH[55] = (m, instr) => {
  if (instr.field === 0) makeInc('X', false)(m, instr);
  else if (instr.field === 1) makeInc('X', true)(m, instr);
  else if (instr.field === 2) makeEnt('X', false)(m, instr);
  else if (instr.field === 3) makeEnt('X', true)(m, instr);
};

// CMPA, CMP1-CMP6, CMPX
DISPATCH[56] = makeCmp('A');
DISPATCH[57] = makeCmp(1);
DISPATCH[58] = makeCmp(2);
DISPATCH[59] = makeCmp(3);
DISPATCH[60] = makeCmp(4);
DISPATCH[61] = makeCmp(5);
DISPATCH[62] = makeCmp(6);
DISPATCH[63] = makeCmp('X');

export function executeInstruction(m: MixMachine, instr: {
  sign: Sign; address: number; index: number; field: number; opcode: number;
}): void {
  const handler = DISPATCH[instr.opcode] ?? handleNop;
  handler(m, instr);
}
