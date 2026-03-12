import React from 'react';
import { useEmulatorStore } from '../../store/emulatorStore';

declare global {
  interface Window {
    fileAPI?: {
      openFile(): Promise<{ content: string; filePath: string } | null>;
      saveFile(content: string, filePath?: string): Promise<string | null>;
    };
  }
}

export default function Toolbar() {
  const {
    assemble, load, step, run, pause, reset,
    runMode, assembledProgram, assemblyErrors,
    source, setSource, setCurrentFilePath, currentFilePath,
  } = useEmulatorStore();

  const canAssemble = true;
  const canLoad = !!assembledProgram && assemblyErrors.length === 0 && runMode !== 'running';
  const canStep = (runMode === 'idle' || runMode === 'paused') && !!assembledProgram;
  const canRun = (runMode === 'idle' || runMode === 'paused') && !!assembledProgram;
  const canPause = runMode === 'running';

  async function handleOpen() {
    if (!window.fileAPI) return;
    const result = await window.fileAPI.openFile();
    if (result) {
      setSource(result.content);
      setCurrentFilePath(result.filePath);
    }
  }

  async function handleSave() {
    if (!window.fileAPI) return;
    const path = await window.fileAPI.saveFile(source, currentFilePath ?? undefined);
    if (path) setCurrentFilePath(path);
  }

  const s: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '6px 12px',
    background: 'var(--bg2)',
    borderBottom: '1px solid var(--border)',
    flexShrink: 0,
  };

  const sep: React.CSSProperties = {
    width: 1,
    height: 20,
    background: 'var(--border)',
    margin: '0 4px',
  };

  const title: React.CSSProperties = {
    fontFamily: 'var(--font-mono)',
    fontWeight: 700,
    fontSize: 13,
    color: 'var(--accent)',
    marginRight: 8,
    letterSpacing: 1,
  };

  return (
    <div style={s}>
      <span style={title}>MIX</span>
      <button onClick={handleOpen}>Open</button>
      <button onClick={handleSave}>Save</button>
      <div style={sep} />
      <button className="primary" onClick={assemble} disabled={!canAssemble}>
        Assemble
      </button>
      <button onClick={load} disabled={!canLoad}>Load</button>
      <div style={sep} />
      <button className="primary" onClick={run} disabled={!canRun}>Run</button>
      <button onClick={step} disabled={!canStep}>Step</button>
      <button onClick={pause} disabled={!canPause}>Pause</button>
      <div style={sep} />
      <button className="danger" onClick={reset}>Reset</button>
    </div>
  );
}
