import { fireEvent, render, screen } from '@testing-library/react';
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

const pdfFile = () => new File(['%PDF-1.7'], 'vertrag.pdf', { type: 'application/pdf' });

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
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
