// Turns a raw sync error into one calm sentence for the History banner. Pure, no React
// Native. The raw message is never shown, so nothing like a token can leak onto the screen.
export function friendlySyncError(raw: string | null, offline: boolean): string {
  const msg = (raw ?? '').toLowerCase();
  if (offline || /network request failed|failed to fetch|network error|timed out/.test(msg)) {
    return "You're offline. Changes will sync when you're back online.";
  }
  // PostgREST: PGRST202 (function not found), PGRST205 (table not found).
  if (/pgrst20[25]|schema cache/.test(msg)) {
    return 'The server needs an update before these can sync. Nothing is lost.';
  }
  return 'Something went wrong. Your changes are safe on this phone. Try again in a moment.';
}
