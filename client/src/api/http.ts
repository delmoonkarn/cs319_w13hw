import { ApiError } from './errors';
import { isRecord, type Parser } from './guards';

/** Our backend (server/). Set VITE_API_URL in client/.env to point somewhere else. */
export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Sent as JSON. */
  body?: unknown;
  signal?: AbortSignal;
}

/**
 * The single entry point to the backend. Sends JSON, turns every failure into an ApiError
 * (the server answers errors as `{ error: "message" }`), and hands the JSON to `parse`.
 * A 204 No Content answer is parsed as undefined.
 */
export async function apiFetch<T>(path: string, parse: Parser<T>, { method = 'GET', body, signal }: Options = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError('network', 'Could not reach the server. Is the backend running (npm run dev in server/)?');
  }

  if (res.status === 204) return parse(undefined);
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = isRecord(json) && typeof json.error === 'string' ? json.error : `The server answered HTTP ${res.status}.`;
    throw new ApiError('http', message, res.status);
  }
  return parse(json);
}

/** For calls whose answer we don't need (DELETE, 204). */
export const ignore: Parser<void> = () => undefined;
