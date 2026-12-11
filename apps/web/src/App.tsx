import { useEffect, useRef, useState } from 'react';
import { ApiError, extractText } from './api.ts';
import { ExtractionResultView } from './components/ExtractionResultView.tsx';
import { FileDropzone } from './components/FileDropzone.tsx';
import type { ExtractionResult } from './types.ts';

type State =
  | { status: 'idle' }
  | { status: 'loading'; fileName: string }
  | { status: 'done'; fileName: string; result: ExtractionResult }
  | { status: 'error'; message: string };

export default function App() {
  const [state, setState] = useState<State>({ status: 'idle' });
  const currentRequest = useRef<AbortController | null>(null);

  useEffect(() => () => currentRequest.current?.abort(), []);

  const handleFile = async (file: File) => {
    // A new file wins: cancel the previous upload so its response can't overwrite this one.
    currentRequest.current?.abort();

    if (!isPdf(file)) {
      currentRequest.current = null;
      setState({
        status: 'error',
        message: `"${file.name}" is not a PDF. Please choose a PDF file.`,
      });
      return;
    }

    const request = new AbortController();
    currentRequest.current = request;
    setState({ status: 'loading', fileName: file.name });

    try {
      const result = await extractText(file, request.signal);
      if (currentRequest.current !== request) return;
      setState({ status: 'done', fileName: file.name, result });
    } catch (error) {
      if (currentRequest.current !== request) return;
      setState({
        status: 'error',
        message:
          error instanceof ApiError ? error.message : 'Something went wrong. Please try again.',
      });
    }
  };

  return (
    <main className="app">
      <header className="app__header">
        <h1>PDF Text Extractor</h1>
        <p className="muted">Upload a PDF to get its text, page by page, ready to copy.</p>
      </header>

      <FileDropzone onFile={handleFile} />

      {state.status === 'loading' && (
        <p className="notice" role="status">
          <span className="spinner" aria-hidden="true" />
          Extracting text from {state.fileName}…
        </p>
      )}

      {state.status === 'error' && (
        <p className="notice notice--error" role="alert">
          {state.message}
        </p>
      )}

      {state.status === 'done' && (
        <ExtractionResultView fileName={state.fileName} result={state.result} />
      )}
    </main>
  );
}

/** A quick check for instant feedback. The server checks the file's actual bytes. */
function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}
