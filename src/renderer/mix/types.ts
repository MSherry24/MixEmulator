// MIX byte: 6-bit value, range 0-63
export type MixByte = number;

export type Sign = '+' | '-';

// Full MIX word: sign + 5 bytes (bytes[0] = most significant)
export interface MixWord {
  sign: Sign;
  bytes: [MixByte, MixByte, MixByte, MixByte, MixByte];
}

// Index register: sign + 2 bytes
export interface MixIndex {
  sign: Sign;
  bytes: [MixByte, MixByte];
}

// J register: always non-negative, 2 bytes
export interface MixJ {
  bytes: [MixByte, MixByte];
}

export type ComparisonIndicator = 'LESS' | 'EQUAL' | 'GREATER';

// Decoded instruction fields from a word
export interface MixInstruction {
  sign: Sign;
  address: number; // signed: -(63*64+63) to +(63*64+63)
  index: MixByte;  // I field: 0-6
  field: MixByte;  // F field: L*8+R
  opcode: MixByte; // C field: 0-63
}

export interface FieldSpec {
  L: number;
  R: number;
}

export interface MachineState {
  rA: MixWord;
  rX: MixWord;
  rI: [MixIndex, MixIndex, MixIndex, MixIndex, MixIndex, MixIndex];
  rJ: MixJ;
  pc: number;
  overflow: boolean;
  comparison: ComparisonIndicator;
  memory: MixWord[];
  halted: boolean;
  cycles: number;
}

// Assembler types
export interface AssemblyError {
  line: number;
  column: number | null;
  message: string;
  severity: 'error' | 'warning';
}

export interface ListingLine {
  sourceLine: number;
  address: number | null;
  word: MixWord | null;
  sourceText: string;
  isInstruction: boolean;
}

export interface AssembledProgram {
  words: Map<number, MixWord>;
  startAddress: number;
  listing: ListingLine[];
  symbols: Map<string, number>;
}
