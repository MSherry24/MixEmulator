import React from 'react';
import { useEmulatorStore } from '../../store/emulatorStore';

export default function StatusBar() {
  const { state, runMode, assemblyErrors, currentFilePath } = useEmulatorStore();

  const s: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    padding: '3px 12px',
    background: 'var(--bg2)',
    borderTop: '1px solid var(--border)',
    fontSize: 11,
    color: 'var(--text-dim)',
    flexShrink: 0,
  };

  const modeColor: Record<string, string> = {
    idle: 'var(--text-muted)',
    running: 'var(--green)',
    paused: 'var(--yellow)',
    halted: 'var(--red)',
  };

  const errorColor = assemblyErrors.length > 0 ? 'var(--red)' : 'var(--green)';

  return (
    <div style={s}>
      <span style={{ color: modeColor[runMode], fontWeight: 600 }}>
        {runMode.toUpperCase()}
      </span>
      <span>PC: {state.pc}</span>
      <span>Cycles: {state.cycles}</span>
      <span>
        Overflow: <span style={{ color: state.overflow ? 'var(--red)' : 'var(--text-muted)' }}>
          {state.overflow ? 'ON' : 'off'}
        </span>
      </span>
      <span>
        CMP: <span style={{
          color: state.comparison === 'EQUAL' ? 'var(--green)'
            : state.comparison === 'LESS' ? 'var(--yellow)' : 'var(--orange)',
        }}>
          {state.comparison}
        </span>
      </span>
      {assemblyErrors.length > 0 && (
        <span style={{ color: errorColor }}>
          {assemblyErrors.length} error{assemblyErrors.length > 1 ? 's' : ''}
        </span>
      )}
      {currentFilePath && (
        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>
          {currentFilePath}
        </span>
      )}
    </div>
  );
}
