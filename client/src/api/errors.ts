export type ApiErrorKind = 'network' | 'http' | 'parse';

/** Any failed call to our backend. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  /** HTTP status for `http` errors, null otherwise. */
  readonly status: number | null;

  constructor(kind: ApiErrorKind, message: string, status: number | null = null) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isRateLimit(): boolean {
    return this.status === 429;
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

/** A short message for any error, for notices. */
export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : 'Something went wrong.');
