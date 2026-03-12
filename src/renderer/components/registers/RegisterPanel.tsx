import React, { useRef } from 'react';
import { useEmulatorStore } from '../../store/emulatorStore';
import { MixWord, MixIndex, MixJ } from '../../mix/types';
import { wordToInt, indexToInt, jToInt } from '../../mix/memory';

function formatByte(b: number): string {
  return b.toString().padStart(2, '0');
}

function WordReg({ label, word, prev }: {
  label: string;
  word: MixWord;
  prev: MixWord | null;
}) {
  const changed = prev && (
    word.sign !== prev.sign || word.bytes.some((b, i) => b !== prev.bytes[i])
  );

  const container: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 8px',
    borderRadius: 4,
    background: changed ? 'rgba(137, 180, 250, 0.08)' : 'transparent',
    transition: 'background 0.3s',
  };

  const labelStyle: React.CSSProperties = {
    width: 36,
    color: 'var(--accent)',
    fontFamily: 'var(--font-mono)',
    fontWeight: 700,
    fontSize: 12,
    flexShrink: 0,
  };

  const signStyle: React.CSSProperties = {
    color: word.sign === '-' ? 'var(--red)' : 'var(--green)',
    fontFamily: 'var(--font-mono)',
    fontWeight: 700,
    fontSize: 13,
    width: 12,
    textAlign: 'center',
  };

  const byteStyle = (i: number): React.CSSProperties => ({
    fontFamily: 'var(--font-mono)',
    fontSize: 12,
    color: prev && word.bytes[i] !== prev.bytes[i] ? 'var(--yellow)' : 'var(--text)',
    background: 'var(--bg2)',
    borderRadius: 3,
    padding: '1px 4px',
    minWidth: 22,
    textAlign: 'center',
  });

  const intVal = wordToInt(word);
  const intStyle: React.CSSProperties = {
    marginLeft: 'auto',
    color: 'var(--text-dim)',
    fontFamily: 'var(--font-mono)',
    fontSize: 11,
  };

  return (
    <div style={container}>
      <span style={labelStyle}>{label}</span>
      <span style={signStyle}>{word.sign}</span>
      {word.bytes.map((b, i) => (
        <span key={i} style={byteStyle(i)}>{formatByte(b)}</span>
      ))}
      <span style={intStyle}>{intVal}</span>
    </div>
  );
}

function IndexReg({ label, reg, prev }: {
  label: string;
  reg: MixIndex;
  prev: MixIndex | null;
}) {
  const changed = prev && (reg.sign !== prev.sign || reg.bytes.some((b, i) => b !== prev.bytes[i]));

  const container: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '3px 8px',
    borderRadius: 4,
    background: changed ? 'rgba(137, 180, 250, 0.08)' : 'transparent',
    transition: 'background 0.3s',
  };

  const signStyle: React.CSSProperties = {
    color: reg.sign === '-' ? 'var(--red)' : 'var(--green)',
    fontFamily: 'var(--font-mono)',
    fontWeight: 700,
    fontSize: 13,
    width: 12,
    textAlign: 'center',
  };

  const byteStyle = (i: number): React.CSSProperties => ({
    fontFamily: 'var(--font-mono)',
    fontSize: 12,
    color: prev && reg.bytes[i] !== prev.bytes[i] ? 'var(--yellow)' : 'var(--text)',
    background: 'var(--bg2)',
    borderRadius: 3,
    padding: '1px 4px',
    minWidth: 22,
    textAlign: 'center',
  });

  const intVal = indexToInt(reg);

  return (
    <div style={container}>
      <span style={{ width: 36, color: 'var(--accent2)', fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 12 }}>
        {label}
      </span>
      <span style={signStyle}>{reg.sign}</span>
      <span style={byteStyle(0)}>{formatByte(reg.bytes[0])}</span>
      <span style={byteStyle(1)}>{formatByte(reg.bytes[1])}</span>
      <span style={{ marginLeft: 'auto', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
        {intVal}
      </span>
    </div>
  );
}

export default function RegisterPanel() {
  const { state } = useEmulatorStore();
  const prevRef = useRef<typeof state | null>(null);
  const prev = prevRef.current;
  // Schedule update after render
  React.useEffect(() => { prevRef.current = state; });

  const panel: React.CSSProperties = {
    padding: '8px 4px',
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    overflowY: 'auto',
    height: '100%',
  };

  const sectionLabel: React.CSSProperties = {
    fontSize: 10,
    color: 'var(--text-muted)',
    letterSpacing: 1,
    textTransform: 'uppercase',
    padding: '6px 8px 2px',
  };

  const divider: React.CSSProperties = {
    height: 1,
    background: 'var(--border)',
    margin: '4px 8px',
  };

  // Flags
  const flagRow: React.CSSProperties = {
    display: 'flex',
    gap: 8,
    padding: '4px 8px',
    alignItems: 'center',
  };

  const ovBadge: React.CSSProperties = {
    padding: '2px 8px',
    borderRadius: 4,
    fontFamily: 'var(--font-mono)',
    fontSize: 11,
    fontWeight: 700,
    background: state.overflow ? 'var(--red)' : 'var(--surface)',
    color: state.overflow ? 'var(--bg3)' : 'var(--text-muted)',
  };

  const cmpColor = state.comparison === 'EQUAL' ? 'var(--green)'
    : state.comparison === 'LESS' ? 'var(--yellow)' : 'var(--orange)';

  const cmpBadge: React.CSSProperties = {
    padding: '2px 8px',
    borderRadius: 4,
    fontFamily: 'var(--font-mono)',
    fontSize: 11,
    fontWeight: 700,
    background: cmpColor,
    color: 'var(--bg3)',
  };

  // J register
  const jVal = jToInt(state.rJ);

  return (
    <div style={panel}>
      <div style={sectionLabel}>Registers</div>
      <WordReg label="rA" word={state.rA} prev={prev?.rA ?? null} />
      <WordReg label="rX" word={state.rX} prev={prev?.rX ?? null} />
      <div style={divider} />
      {state.rI.map((ri, i) => (
        <IndexReg key={i} label={`rI${i + 1}`} reg={ri} prev={prev?.rI[i] ?? null} />
      ))}
      <div style={divider} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 8px' }}>
        <span style={{ width: 36, color: 'var(--teal)', fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 12 }}>rJ</span>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, background: 'var(--bg2)', borderRadius: 3, padding: '1px 4px', minWidth: 22, textAlign: 'center' }}>
          {formatByte(state.rJ.bytes[0])}
        </span>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, background: 'var(--bg2)', borderRadius: 3, padding: '1px 4px', minWidth: 22, textAlign: 'center' }}>
          {formatByte(state.rJ.bytes[1])}
        </span>
        <span style={{ marginLeft: 'auto', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          {jVal}
        </span>
      </div>
      <div style={divider} />
      <div style={sectionLabel}>Flags</div>
      <div style={flagRow}>
        <span style={{ color: 'var(--text-dim)', fontSize: 11 }}>OV:</span>
        <span style={ovBadge}>{state.overflow ? 'ON' : 'off'}</span>
        <span style={{ color: 'var(--text-dim)', fontSize: 11, marginLeft: 8 }}>CMP:</span>
        <span style={cmpBadge}>{state.comparison}</span>
      </div>
      <div style={divider} />
      <div style={{ padding: '4px 8px', display: 'flex', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>PC</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--accent)' }}>{state.pc}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>CYCLES</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--text-dim)' }}>{state.cycles}</span>
        </div>
      </div>
    </div>
  );
}
