/**
 * Expected, user-facing errors. `code` maps to `errors.<code>` in messages/*.json.
 * Anything that is not an AppError is treated as an internal error and never
 * shown to the user verbatim.
 */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly params?: Record<string, string | number>,
  ) {
    super(code);
    this.name = "AppError";
  }
}

export const isAppError = (e: unknown): e is AppError => e instanceof AppError;
