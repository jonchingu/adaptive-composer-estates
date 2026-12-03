/**
 * The agent's access token. Kept in sessionStorage only (gone when the tab closes) and sent
 * as a Bearer header; never in the bundle or a URL. The quick listing page uses the same key.
 */
export const TOKEN_KEY = "onesay.agentToken";

type TokenStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The tab's sessionStorage, or null where the browser blocks it. */
function tabStore(): TokenStore | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Trimmed input, or null if it could not go in a header (empty, spaces inside, non-ASCII). */
export function cleanToken(input: string): string | null {
  const token = input.trim();
  return /^[\x21-\x7e]+$/.test(token) ? token : null;
}

export function readToken(store: TokenStore | null = tabStore()): string | null {
  try {
    return cleanToken(store?.getItem(TOKEN_KEY) ?? "");
  } catch {
    return null;
  }
}

/** Storage errors are ignored: the page still holds the token until it is closed or reloaded. */
export function saveToken(token: string, store: TokenStore | null = tabStore()): void {
  try {
    store?.setItem(TOKEN_KEY, token);
  } catch {}
}

export function clearToken(store: TokenStore | null = tabStore()): void {
  try {
    store?.removeItem(TOKEN_KEY);
  } catch {}
}
