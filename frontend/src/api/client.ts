const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export class ApiError extends Error {
  public readonly status: number;
  public readonly details?: Record<string, string[]>;

  constructor(message: string, status: number, details?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

/** Sends a typed HTTP request to the backend API. */
export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 45000);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      credentials: 'include',
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) throw new Error('The server did not respond. Check your connection and try again.');
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }

  if (!response.ok) {
    let errorMessage = `Request failed with status ${response.status}`;
    let details: Record<string, string[]> | undefined;
    try {
      const body = (await response.json()) as { error?: string; details?: Record<string, string[]> };
      if (body.error) {
        const detailMessages = Object.values(body.details ?? {}).flat();
        errorMessage = detailMessages.length ? `${body.error}: ${detailMessages.join(' ')}` : body.error;
        details = body.details;
      }
    } catch {
      // Ignore non-JSON error responses
    }
    throw new ApiError(errorMessage, response.status, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
