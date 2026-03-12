import React, { useRef, useState, useCallback } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useEmulatorStore } from '../../store/emulatorStore';
import { wordToInt, wordToAlf, decodeInstruction } from '../../mix/memory';
import { MixWord } from '../../mix/types';

// Rough disassembly of a word as an instruction
const OPCODE_NAMES: Record<number, string> = {
  0:'NOP',1:'ADD',2:'SUB',3:'MUL',4:'DIV',5:'NUM/CHAR/HLT',6:'SHIFT',7:'MOVE',
  8:'LDA',9:'LD1',10:'LD2',11:'LD3',12:'LD4',13:'LD5',14:'LD6',15:'LDX',
  16:'LDAN',17:'LD1N',18:'LD2N',19:'LD3N',20:'LD4N',21:'LD5N',22:'LD6N',23:'LDXN',
  24:'STA',25:'ST1',26:'ST2',27:'ST3',28:'ST4',29:'ST5',30:'ST6',31:'STX',
  32:'STJ',33:'STZ',34:'JBUS',35:'IOC',36:'IN',37:'OUT',38:'JRED',39:'JMP',
  40:'JA',41:'J1',42:'J2',43:'J3',44:'J4',45:'J5',46:'J6',47:'JX',
  48:'ENTA',49:'ENT1',50:'ENT2',51:'ENT3',52:'ENT4',53:'ENT5',54:'ENT6',55:'ENTX',
  56:'CMPA',57:'CMP1',58:'CMP2',59:'CMP3',60:'CMP4',61:'CMP5',62:'CMP6',63:'CMPX',
};

function disassemble(w: MixWord): string {
  const { address, index, field, opcode } = decodeInstruction(w);
  const name = OPCODE_NAMES[opcode] ?? `C${opcode}`;
  const idx = index ? `,${index}` : '';
  return `${name} ${address}${idx}(${field})`;
}

function MemoryRow({ index, style, pc, breakpoints, onToggleBp }: {
  index: number;
  style: React.CSSProperties;
  pc: number;
  breakpoints: Set<number>;
  onToggleBp: (addr: number) => void;
}) {
  const word = useEmulatorStore(s => s.state.memory[index]);
  const isPC = index === pc;
  const isBp = breakpoints.has(index);
  const intVal = wordToInt(word);

  const row: React.CSSProperties = {
    ...style,
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    padding: '0 6px',
    fontFamily: 'var(--font-mono)',
    fontSize: 11,
    background: isPC ? 'rgba(137, 180, 250, 0.15)' : 'transparent',
    borderLeft: `3px solid ${isPC ? 'var(--accent)' : isBp ? 'var(--red)' : 'transparent'}`,
    cursor: 'pointer',
    userSelect: 'none',
  };

  const addrStyle: React.CSSProperties = {
    width: 36,
    color: isPC ? 'var(--accent)' : 'var(--text-muted)',
    flexShrink: 0,
    fontWeight: isPC ? 700 : 400,
  };

  const signStyle: React.CSSProperties = {
    color: word.sign === '-' ? 'var(--red)' : 'var(--text-muted)',
    width: 8,
    textAlign: 'center',
    flexShrink: 0,
  };

  return (
    <div style={row} onClick={() => onToggleBp(index)}>
      <span style={addrStyle}>{index}</span>
      <span style={signStyle}>{word.sign}</span>
      {word.bytes.map((b, i) => (
        <span key={i} style={{ width: 18, textAlign: 'right', color: 'var(--text-dim)' }}>
          {b}
        </span>
      ))}
      <span style={{ marginLeft: 6, color: 'var(--text-muted)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {intVal !== 0 ? disassemble(word) : ''}
      </span>
    </div>
  );
}

export default function MemoryViewer() {
  const { state, breakpoints, toggleBreakpoint } = useEmulatorStore();
  const [jumpAddr, setJumpAddr] = useState('');
  const parentRef = useRef<HTMLDivElement>(null);

  const rowVirtualizer = useVirtualizer({
    count: 4000,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 20,
    overscan: 20,
  });

  const handleJump = useCallback(() => {
    const addr = parseInt(jumpAddr);
    if (!isNaN(addr) && addr >= 0 && addr < 4000) {
      rowVirtualizer.scrollToIndex(addr, { align: 'center' });
    }
  }, [jumpAddr, rowVirtualizer]);

  const handleJumpToPC = useCallback(() => {
    rowVirtualizer.scrollToIndex(state.pc, { align: 'center' });
  }, [state.pc, rowVirtualizer]);

  const header: React.CSSProperties = {
    padding: '6px 8px',
    borderBottom: '1px solid var(--border)',
    display: 'flex',
    gap: 6,
    alignItems: 'center',
    flexShrink: 0,
  };

  const title: React.CSSProperties = {
    fontSize: 11,
    color: 'var(--text-muted)',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginRight: 8,
  };

  const colHeader: React.CSSProperties = {
    display: 'flex',
    gap: 4,
    padding: '2px 6px 2px 9px',
    fontFamily: 'var(--font-mono)',
    fontSize: 10,
    color: 'var(--text-muted)',
    borderBottom: '1px solid var(--border)',
    flexShrink: 0,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={header}>
        <span style={title}>Memory</span>
        <input
          value={jumpAddr}
          onChange={e => setJumpAddr(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleJump()}
          placeholder="addr"
          style={{ width: 60 }}
        />
        <button onClick={handleJump}>Go</button>
        <button onClick={handleJumpToPC}>→PC</button>
      </div>
      <div style={colHeader}>
        <span style={{ width: 36 }}>ADDR</span>
        <span style={{ width: 8 }}>S</span>
        {[1,2,3,4,5].map(i => (
          <span key={i} style={{ width: 18, textAlign: 'right' }}>{i}</span>
        ))}
        <span style={{ marginLeft: 6 }}>DISASM</span>
      </div>
      <div ref={parentRef} style={{ flex: 1, overflowY: 'auto' }}>
        <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}>
          {rowVirtualizer.getVirtualItems().map(vItem => (
            <MemoryRow
              key={vItem.index}
              index={vItem.index}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: vItem.size,
                transform: `translateY(${vItem.start}px)`,
              }}
              pc={state.pc}
              breakpoints={breakpoints}
              onToggleBp={toggleBreakpoint}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
