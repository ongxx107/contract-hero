import { useMemo } from 'react';
import type { ExtractionResult } from '../types.ts';
import { CopyButton } from './CopyButton.tsx';

interface Props {
  fileName: string;
  result: ExtractionResult;
}

const numberFormat = new Intl.NumberFormat('en');

export function ExtractionResultView({ fileName, result }: Props) {
  const fullText = useMemo(
    () =>
      result.pages
        .map(({ text }) => text)
        .filter(Boolean)
        .join('\n\n'),
    [result],
  );
  const hasText = result.characterCount > 0;

  return (
    <section className="result" aria-labelledby="result-title">
      <header className="result__header">
        <div className="result__meta">
          <h2 id="result-title" className="result__title">
            {fileName}
          </h2>
          <p className="muted">
            {result.pageCount} {result.pageCount === 1 ? 'page' : 'pages'} ·{' '}
            {numberFormat.format(result.characterCount)} characters
          </p>
        </div>
        <div className="result__actions">
          <CopyButton text={fullText} disabled={!hasText} />
          <button
            type="button"
            className="button"
            onClick={() => downloadText(fullText, toTxtName(fileName))}
            disabled={!hasText}
          >
            Download .txt
          </button>
        </div>
      </header>

      {result.warnings.map((warning) => (
        <p key={warning.code} className="notice notice--warning">
          {warning.message}
        </p>
      ))}

      <ol className="pages">
        {result.pages.map(({ page, text }) => (
          <li key={page} className="page" aria-labelledby={`page-${page}`}>
            <h3 id={`page-${page}`} className="page__label">
              Page {page}
            </h3>
            {text ? (
              <pre className="page__text">{text}</pre>
            ) : (
              <p className="page__empty">No text on this page.</p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function toTxtName(fileName: string): string {
  return `${fileName.replace(/\.pdf$/i, '')}.txt`;
}

function downloadText(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
