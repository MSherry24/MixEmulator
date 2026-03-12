import React, { useRef, useEffect, useState } from 'react';
import { useEmulatorStore } from '../../store/emulatorStore';
import { wordToString } from '../../mix/memory';
import { ListingLine } from '../../mix/types';

// Simple textarea-based MIXAL editor with syntax highlighting via a pre overlay
function MixalEditor() {
  const { source, setSource } = useEmulatorStore();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);

  function highlight(code: string): string {
    // Simple syntax highlighting via HTML
    return code
      .split('\n')
      .map(line => {
        if (line.trimStart().startsWith('*')) {
          return `<span style="color:var(--text-muted)">${escHtml(line)}</span>`;
        }
        // Label (starts at col 0, non-space)
        let result = line;
        // We'll do minimal highlighting: highlight keywords
        result = escHtml(line)
          .replace(/\b(LDA|LDX|LD[1-6]|LDAN|LDXN|LD[1-6]N|STA|STX|ST[1-6]|STJ|STZ|ADD|SUB|MUL|DIV|NUM|CHAR|HLT|SLA|SRA|SLAX|SRAX|SLC|SRC|MOVE|JMP|JSJ|JOV|JNOV|JL|JE|JG|JGE|JNE|JLE|JAN|JAZ|JAP|JANN|JANZ|JANP|JXN|JXZ|JXP|JXNN|JXNZ|JXNP|J[1-6][NZP]|J[1-6]N[NZP]|INCA|DECA|ENTA|ENNA|INC[1-6X]|DEC[1-6X]|ENT[1-6X]|ENN[1-6X]|CMPA|CMPX|CMP[1-6]|NOP|IN|OUT|IOC|JBUS|JRED)\b/g,
            '<span style="color:var(--accent)">$1</span>')
          .replace(/\b(ORIG|EQU|CON|ALF|END)\b/g,
            '<span style="color:var(--accent2)">$1</span>');
        return result;
      })
      .join('\n');
  }

  function escHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function syncScroll() {
    if (textareaRef.current && highlightRef.current) {
      highlightRef.current.scrollTop = textareaRef.current.scrollTop;
      highlightRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  }

  const wrapper: React.CSSProperties = {
    position: 'relative',
    flex: 1,
    overflow: 'hidden',
    background: 'var(--bg2)',
  };

  const shared: React.CSSProperties = {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    fontFamily: 'var(--font-mono)',
    fontSize: 12,
    lineHeight: '18px',
    padding: '8px',
    tabSize: 8,
    whiteSpace: 'pre',
    overflowWrap: 'normal',
    overflow: 'auto',
    margin: 0,
    border: 'none',
    outline: 'none',
  };

  return (
    <div style={wrapper}>
      <pre
        ref={highlightRef}
        style={{ ...shared, color: 'var(--text)', pointerEvents: 'none', zIndex: 0 }}
        dangerouslySetInnerHTML={{ __html: highlight(source) + '\n' }}
      />
      <textarea
        ref={textareaRef}
        value={source}
        onChange={e => setSource(e.target.value)}
        onScroll={syncScroll}
        spellCheck={false}
        style={{
          ...shared,
          color: 'transparent',
          caretColor: 'var(--text)',
          background: 'transparent',
          resize: 'none',
          zIndex: 1,
        }}
      />
    </div>
  );
}

function ProgramListing() {
  const { assembledProgram, state, breakpoints, toggleBreakpoint } = useEmulatorStore();
  const listingRef = useRef<HTMLDivElement>(null);
  const pcRowRef = useRef<HTMLDivElement>(null);

  // Scroll to PC row when PC changes
  useEffect(() => {
    if (pcRowRef.current) {
      pcRowRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [state.pc]);

  if (!assembledProgram) return null;

  return (
    <div style={{ flex: 1, overflowY: 'auto', background: 'var(--bg3)', borderTop: '1px solid var(--border)' }} ref={listingRef}>
      <div style={{
        display: 'flex',
        gap: 6,
        padding: '2px 6px',
        fontFamily: 'var(--font-mono)',
        fontSize: 10,
        color: 'var(--text-muted)',
        borderBottom: '1px solid var(--border)',
        position: 'sticky',
        top: 0,
        background: 'var(--bg3)',
      }}>
        <span style={{ width: 36 }}>ADDR</span>
        <span style={{ width: 110 }}>WORD</span>
        <span>SOURCE</span>
      </div>
      {assembledProgram.listing.map((line, i) => {
        const isPC = line.address !== null && line.address === state.pc && line.isInstruction;
        const isBp = line.address !== null && breakpoints.has(line.address);
        return (
          <div
            key={i}
            ref={isPC ? pcRowRef : undefined}
            onClick={() => line.address !== null && toggleBreakpoint(line.address)}
            style={{
              display: 'flex',
              gap: 6,
              padding: '1px 6px',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              background: isPC ? 'rgba(137, 180, 250, 0.15)' : 'transparent',
              borderLeft: `3px solid ${isPC ? 'var(--accent)' : isBp ? 'var(--red)' : 'transparent'}`,
              cursor: line.address !== null ? 'pointer' : 'default',
              whiteSpace: 'pre',
            }}
          >
            <span style={{ width: 36, color: isPC ? 'var(--accent)' : 'var(--text-muted)', flexShrink: 0 }}>
              {line.address !== null ? line.address : ''}
            </span>
            <span style={{ width: 110, color: 'var(--text-dim)', flexShrink: 0 }}>
              {line.word ? wordToString(line.word) : ''}
            </span>
            <span style={{ color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {line.sourceText}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function ErrorPanel() {
  const { assemblyErrors } = useEmulatorStore();
  if (assemblyErrors.length === 0) return null;
  return (
    <div style={{
      background: 'rgba(243, 139, 168, 0.1)',
      borderTop: '1px solid var(--red)',
      padding: '4px 8px',
      maxHeight: 120,
      overflowY: 'auto',
      flexShrink: 0,
    }}>
      {assemblyErrors.map((e, i) => (
        <div key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--red)', padding: '1px 0' }}>
          Line {e.line}: {e.message}
        </div>
      ))}
    </div>
  );
}

export default function CodePanel() {
  const { assembledProgram } = useEmulatorStore();
  const [tab, setTab] = useState<'editor' | 'listing'>('editor');

  const tabBar: React.CSSProperties = {
    display: 'flex',
    gap: 1,
    background: 'var(--bg2)',
    borderBottom: '1px solid var(--border)',
    flexShrink: 0,
  };

  const tabStyle = (active: boolean): React.CSSProperties => ({
    padding: '5px 14px',
    fontSize: 11,
    cursor: 'pointer',
    color: active ? 'var(--accent)' : 'var(--text-muted)',
    borderBottom: active ? '2px solid var(--accent)' : '2px solid transparent',
    background: 'transparent',
    border: 'none',
    borderRadius: 0,
    fontFamily: 'var(--font-ui)',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={tabBar}>
        <button style={tabStyle(tab === 'editor')} onClick={() => setTab('editor')}>
          MIXAL Editor
        </button>
        <button style={tabStyle(tab === 'listing')} onClick={() => setTab('listing')} disabled={!assembledProgram}>
          Listing {assembledProgram ? `(${assembledProgram.words.size} words)` : ''}
        </button>
      </div>

      {tab === 'editor' ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <MixalEditor />
          <ErrorPanel />
        </div>
      ) : (
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <ProgramListing />
        </div>
      )}
    </div>
  );
}
