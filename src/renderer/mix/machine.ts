import {
  MachineState, MixWord, MixIndex, MixJ, ComparisonIndicator,
} from './types';
import {
  MEMORY_SIZE, zeroWord, zeroIndex, zeroJ, cloneWord, cloneIndex,
  wordToInt, indexToInt, intToWord, intToIndex, intToJ,
  decodeInstruction, getField, setField, fieldSpecFromByte,
} from './memory';
import { executeInstruction } from './instructions';

export class MixMachine {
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

  constructor() {
    this.rA = zeroWord();
    this.rX = zeroWord();
    this.rI = [zeroIndex(), zeroIndex(), zeroIndex(), zeroIndex(), zeroIndex(), zeroIndex()];
    this.rJ = zeroJ();
    this.pc = 0;
    this.overflow = false;
    this.comparison = 'EQUAL';
    this.memory = Array.from({ length: MEMORY_SIZE }, () => zeroWord());
    this.halted = false;
    this.cycles = 0;
  }

  reset(): void {
    this.rA = zeroWord();
    this.rX = zeroWord();
    this.rI = [zeroIndex(), zeroIndex(), zeroIndex(), zeroIndex(), zeroIndex(), zeroIndex()];
    this.rJ = zeroJ();
    this.pc = 0;
    this.overflow = false;
    this.comparison = 'EQUAL';
    this.memory = Array.from({ length: MEMORY_SIZE }, () => zeroWord());
    this.halted = false;
    this.cycles = 0;
  }

  // Load a program into memory without resetting registers
  load(words: Map<number, MixWord>, startAddress: number): void {
    this.memory = Array.from({ length: MEMORY_SIZE }, () => zeroWord());
    for (const [addr, word] of words) {
      if (addr >= 0 && addr < MEMORY_SIZE) {
        this.memory[addr] = cloneWord(word);
      }
    }
    this.pc = startAddress;
    this.halted = false;
    this.cycles = 0;
    this.rA = zeroWord();
    this.rX = zeroWord();
    this.rI = [zeroIndex(), zeroIndex(), zeroIndex(), zeroIndex(), zeroIndex(), zeroIndex()];
    this.rJ = zeroJ();
    this.overflow = false;
    this.comparison = 'EQUAL';
  }

  // Compute effective address for an instruction
  effectiveAddress(address: number, index: number): number {
    if (index === 0) return address;
    return address + indexToInt(this.rI[index - 1]);
  }

  step(): void {
    if (this.halted) return;
    if (this.pc < 0 || this.pc >= MEMORY_SIZE) {
      this.halted = true;
      return;
    }
    const instrWord = this.memory[this.pc];
    const instr = decodeInstruction(instrWord);
    this.pc++;
    executeInstruction(this, instr);
  }

  getState(): MachineState {
    return {
      rA: cloneWord(this.rA),
      rX: cloneWord(this.rX),
      rI: this.rI.map(cloneIndex) as MachineState['rI'],
      rJ: { bytes: [...this.rJ.bytes] as MixJ['bytes'] },
      pc: this.pc,
      overflow: this.overflow,
      comparison: this.comparison,
      memory: this.memory.map(cloneWord),
      halted: this.halted,
      cycles: this.cycles,
    };
  }
}
