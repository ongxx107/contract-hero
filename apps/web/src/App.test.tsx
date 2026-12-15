import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from './App.tsx';
import type { ExtractionResult } from './types.ts';

const result: ExtractionResult = {
  pageCount: 2,
  characterCount: 46,
  pages: [
    { page: 1, text: 'Dienstleistungsvertrag\nHauptstraße 1, 10115 Berlin' },
    { page: 2, text: '' },
  ],
  warnings: [
    {
      code: 'PAGES_WITHOUT_TEXT',
      pages: [2],
      message: 'Page 2 has no extractable text; it may be a scanned image.',
    },
  ],
};

const pdfFile = (name = 'vertrag.pdf') => new File(['%PDF-1.7'], name, { type: 'application/pdf' });

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(status, body));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Leaves every request open, so a test decides when and in which order they finish. */
function mockPendingFetch() {
  const requests: {
    signal: AbortSignal;
    resolve: (response: Response) => void;
    reject: (error: unknown) => void;
  }[] = [];
  vi.stubGlobal(
    'fetch',
    (_url: string, init: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        requests.push({ signal: init.signal!, resolve, reject });
      }),
  );
  return requests;
}

describe('App', () => {
  it('uploads the chosen PDF and shows the text of each page', async () => {
    const fetchMock = mockFetch(200, result);
    const user = userEvent.setup();
    render(<App />);

    await user.upload(screen.getByLabelText(/choose a file/i), pdfFile());

    expect(await screen.findByRole('heading', { name: 'vertrag.pdf' })).toBeInTheDocument();
    expect(screen.getByText(/Hauptstraße 1, 10115 Berlin/)).toBeInTheDocument();
    expect(screen.getByText('2 pages · 46 characters')).toBeInTheDocument();
    expect(screen.getByText('No text on this page.')).toBeInTheDocument();
    expect(screen.getByText(/Page 2 has no extractable text/)).toBeInTheDocument();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/extract');
    expect((init.body as FormData).get('file')).toBeInstanceOf(File);
  });

  it('copies the whole text to the clipboard, pages separated by a blank line', async () => {
    mockFetch(200, {
      ...result,
      pages: [...result.pages, { page: 3, text: '§ 3 Laufzeit' }],
    });
    const user = userEvent.setup();
    render(<App />);

    await user.upload(screen.getByLabelText(/choose a file/i), pdfFile());
    await user.click(await screen.findByRole('button', { name: 'Copy all text' }));

    expect(await navigator.clipboard.readText()).toBe(
      'Dienstleistungsvertrag\nHauptstraße 1, 10115 Berlin\n\n§ 3 Laufzeit',
    );
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('says so when copying to the clipboard fails', async () => {
    mockFetch(200, result);
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Not allowed'));
    render(<App />);

    await user.upload(screen.getByLabelText(/choose a file/i), pdfFile());
    await user.click(await screen.findByRole('button', { name: 'Copy all text' }));

    expect(await screen.findByRole('button', { name: /copy failed/i })).toBeInTheDocument();
  });

  it('downloads the whole text as a .txt file named after the PDF', async () => {
    mockFetch(200, {
      ...result,
      pages: [...result.pages, { page: 3, text: '§ 3 Laufzeit' }],
    });
    // jsdom has neither object URLs nor downloads.
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:text');
    const revokeObjectURL = vi.fn<(url: string) => void>();
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const user = userEvent.setup();
    render(<App />);

    await user.upload(screen.getByLabelText(/choose a file/i), pdfFile('Vertrag.PDF'));
    await user.click(await screen.findByRole('button', { name: 'Download .txt' }));

    expect(click).toHaveBeenCalledOnce();
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('Vertrag.txt');
    expect(link.href).toBe('blob:text');
    expect(await createObjectURL.mock.calls[0][0].text()).toBe(
      'Dienstleistungsvertrag\nHauptstraße 1, 10115 Berlin\n\n§ 3 Laufzeit',
    );
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:text'));
  });

  describe('when a second PDF is chosen while the first is still loading', () => {
    async function uploadTwo() {
      const requests = mockPendingFetch();
      const user = userEvent.setup();
      render(<App />);
      await user.upload(screen.getByLabelText(/choose a file/i), pdfFile('first.pdf'));
      await user.upload(screen.getByLabelText(/choose a file/i), pdfFile('second.pdf'));
      return requests;
    }

    it('cancels the first upload without showing an error', async () => {
      const [first, second] = await uploadTwo();

      expect(first.signal.aborted).toBe(true);
      expect(second.signal.aborted).toBe(false);

      // What the browser does with a cancelled request.
      await act(async () => first.reject(first.signal.reason));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('second.pdf');

      await act(async () => second.resolve(jsonResponse(200, result)));
      expect(await screen.findByRole('heading', { name: 'second.pdf' })).toBeInTheDocument();
    });

    it('never shows the first result, even if it still arrives', async () => {
      const [first, second] = await uploadTwo();

      await act(async () => second.resolve(jsonResponse(200, result)));
      expect(await screen.findByRole('heading', { name: 'second.pdf' })).toBeInTheDocument();

      await act(async () => first.resolve(jsonResponse(200, result)));
      expect(screen.getByRole('heading', { name: 'second.pdf' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'first.pdf' })).not.toBeInTheDocument();
    });
  });

  it('tells the user when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')),
    );
    const user = userEvent.setup();
    render(<App />);

    await user.upload(screen.getByLabelText(/choose a file/i), pdfFile());

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
  });

  it("shows the server's explanation when a PDF can't be processed", async () => {
    mockFetch(422, {
      statusCode: 422,
      code: 'PDF_ENCRYPTED',
      message: 'This PDF is password-protected. Remove the password and upload it again.',
    });
    const user = userEvent.setup();
    render(<App />);

    await user.upload(screen.getByLabelText(/choose a file/i), pdfFile());

    expect(await screen.findByRole('alert')).toHaveTextContent('password-protected');
  });

  it('rejects a dropped non-PDF without uploading it', () => {
    const fetchMock = mockFetch(200, result);
    render(<App />);

    const dropzone = screen.getByText(/drop a pdf here/i).closest('label')!;
    const textFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.drop(dropzone, { dataTransfer: { files: [textFile] } });

    expect(screen.getByRole('alert')).toHaveTextContent('"notes.txt" is not a PDF');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
