import { useEffect, useState } from 'react';

type CopyState = 'idle' | 'copied' | 'failed';

const LABELS: Record<CopyState, string> = {
  idle: 'Copy all text',
  copied: 'Copied',
  failed: 'Copy failed: select the text instead',
};

export function CopyButton({ text, disabled }: { text: string; disabled?: boolean }) {
  const [state, setState] = useState<CopyState>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      // Clipboard access needs a secure context and permission; don't fail silently.
      setState('failed');
    }
  };

  return (
    <button type="button" className="button button--primary" onClick={copy} disabled={disabled}>
      <span aria-live="polite">{LABELS[state]}</span>
    </button>
  );
}
