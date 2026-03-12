import React from 'react';
import Toolbar from './components/layout/Toolbar';
import StatusBar from './components/layout/StatusBar';
import RegisterPanel from './components/registers/RegisterPanel';
import MemoryViewer from './components/memory/MemoryViewer';
import CodePanel from './components/editor/CodePanel';

const styles: Record<string, React.CSSProperties> = {
  app: {
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    overflow: 'hidden',
    background: 'var(--bg3)',
  },
  main: {
    display: 'grid',
    gridTemplateColumns: '280px 1fr 320px',
    flex: 1,
    overflow: 'hidden',
    gap: 1,
    background: 'var(--border)',
  },
  panel: {
    background: 'var(--bg)',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
};

export default function App() {
  return (
    <div style={styles.app}>
      <Toolbar />
      <div style={styles.main}>
        <div style={styles.panel}>
          <RegisterPanel />
        </div>
        <div style={styles.panel}>
          <CodePanel />
        </div>
        <div style={styles.panel}>
          <MemoryViewer />
        </div>
      </div>
      <StatusBar />
    </div>
  );
}
