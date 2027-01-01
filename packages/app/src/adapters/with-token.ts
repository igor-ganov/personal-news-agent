import type { AuthError } from "@pna/auth";
import { err, ok, type Result } from "@pna/core";
import { appError, type AppError } from "../errors.js";

/** Where the token comes from — the account service holds the live session. */
export interface TokenSource {
  current(): { readonly token: string } | null;
}

/** User-facing copy: the UI speaks Russian by design. */
const NO_SESSION: AppError = appError("unauthorized", "Нужно войти в аккаунт");

/** One vocabulary for failures: the UI never sees an auth-shaped error. */
const toAppError = (error: AuthError): AppError => appError(error.kind, error.message);

/**
 * Runs one call of the account API with the token of the session live at that
 * moment: signing out and back in during a session must not leave a gateway
 * using a dead one.
 */
export const withToken =
  (sessions: TokenSource) =>
  async <T>(call: (token: string) => Promise<Result<T, AuthError>>): Promise<Result<T, AppError>> => {
    const session = sessions.current();
    if (!session) return err(NO_SESSION);
    const result = await call(session.token);
    return result.ok ? ok(result.value) : err(toAppError(result.error));
  };
