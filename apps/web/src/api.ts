import type { ApiErrorBody, ExtractionResult } from './types.ts';

/** An error with a message that is safe and useful to show to the user. */
export class ApiError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

export async function extractText(file: File, signal?: AbortSignal): Promise<ExtractionResult> {
  const body = new FormData();
  body.append('file', file);

  let response: Response;
  try {
    response = await fetch('/api/extract', { method: 'POST', body, signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(
      'Could not reach the server. Check your connection and try again.',
      'NETWORK_ERROR',
    );
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as Partial<ApiErrorBody> | null;
    throw new ApiError(
      payload?.message ?? `The server responded with an error (${response.status}).`,
      payload?.code ?? 'HTTP_ERROR',
    );
  }

  return (await response.json()) as ExtractionResult;
}
