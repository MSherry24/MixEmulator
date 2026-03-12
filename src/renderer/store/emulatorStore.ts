import { create } from 'zustand';
import { MixMachine } from '../mix/machine';
import { assemble } from '../mix/assembler/assembler';
import { MachineState, AssemblyError, AssembledProgram } from '../mix/types';
import { zeroWord } from '../mix/memory';

const MEMORY_SIZE = 4000;

function emptyState(): MachineState {
  return {
    rA: zeroWord(),
    rX: zeroWord(),
    rI: [
      { sign: '+', bytes: [0, 0] },
      { sign: '+', bytes: [0, 0] },
      { sign: '+', bytes: [0, 0] },
      { sign: '+', bytes: [0, 0] },
      { sign: '+', bytes: [0, 0] },
      { sign: '+', bytes: [0, 0] },
    ],
    rJ: { bytes: [0, 0] },
    pc: 0,
    overflow: false,
    comparison: 'EQUAL',
    memory: Array.from({ length: MEMORY_SIZE }, () => zeroWord()),
    halted: false,
    cycles: 0,
  };
}

type RunMode = 'idle' | 'running' | 'paused' | 'halted';

interface EmulatorStore {
  machine: MixMachine;
  state: MachineState;
  source: string;
  assemblyErrors: AssemblyError[];
  assembledProgram: AssembledProgram | null;
  runMode: RunMode;
  breakpoints: Set<number>;
  currentFilePath: string | null;
  stepsPerTick: number;

  setSource(src: string): void;
  assemble(): void;
  load(): void;
  step(): void;
  run(): void;
  pause(): void;
  reset(): void;
  toggleBreakpoint(address: number): void;
  setCurrentFilePath(path: string | null): void;
  setStepsPerTick(n: number): void;
}

let runIntervalId: ReturnType<typeof setInterval> | null = null;

function stopRunLoop() {
  if (runIntervalId !== null) {
    clearInterval(runIntervalId);
    runIntervalId = null;
  }
}

const DEFAULT_SOURCE = `* MIX emulator - sample program
* Write your MIXAL program here
*
* Example: compute 1+2 and store in memory[100]
      ORIG 3000
START ENTA 1
      INCA 2
      STA  100
      HLT
      END  START
`;

export const useEmulatorStore = create<EmulatorStore>((set, get) => {
  const machine = new MixMachine();

  return {
    machine,
    state: emptyState(),
    source: DEFAULT_SOURCE,
    assemblyErrors: [],
    assembledProgram: null,
    runMode: 'idle',
    breakpoints: new Set(),
    currentFilePath: null,
    stepsPerTick: 100,

    setSource(src) {
      set({ source: src });
    },

    assemble() {
      const { source } = get();
      const { program, errors } = assemble(source);
      set({ assembledProgram: errors.length === 0 ? program : null, assemblyErrors: errors });
    },

    load() {
      const { assembledProgram, machine } = get();
      if (!assembledProgram) return;
      stopRunLoop();
      machine.load(assembledProgram.words, assembledProgram.startAddress);
      set({ state: machine.getState(), runMode: 'idle' });
    },

    step() {
      const { machine, runMode } = get();
      if (runMode === 'running') return;
      if (machine.halted) {
        set({ runMode: 'halted' });
        return;
      }
      machine.step();
      const state = machine.getState();
      set({ state, runMode: state.halted ? 'halted' : 'paused' });
    },

    run() {
      const { machine, breakpoints, stepsPerTick } = get();
      if (machine.halted) return;
      set({ runMode: 'running' });

      stopRunLoop();
      runIntervalId = setInterval(() => {
        const { machine, breakpoints } = get();
        if (machine.halted) {
          stopRunLoop();
          set({ state: machine.getState(), runMode: 'halted' });
          return;
        }

        for (let i = 0; i < stepsPerTick; i++) {
          machine.step();
          if (machine.halted || breakpoints.has(machine.pc)) {
            stopRunLoop();
            set({
              state: machine.getState(),
              runMode: machine.halted ? 'halted' : 'paused',
            });
            return;
          }
        }
        set({ state: machine.getState() });
      }, 16); // ~60fps
    },

    pause() {
      stopRunLoop();
      const { machine } = get();
      set({ state: machine.getState(), runMode: 'paused' });
    },

    reset() {
      stopRunLoop();
      const { machine } = get();
      machine.reset();
      set({ state: machine.getState(), runMode: 'idle', assemblyErrors: [], assembledProgram: null });
    },

    toggleBreakpoint(address) {
      const { breakpoints } = get();
      const next = new Set(breakpoints);
      if (next.has(address)) next.delete(address);
      else next.add(address);
      set({ breakpoints: next });
    },

    setCurrentFilePath(path) {
      set({ currentFilePath: path });
    },

    setStepsPerTick(n) {
      set({ stepsPerTick: n });
    },
  };
});
