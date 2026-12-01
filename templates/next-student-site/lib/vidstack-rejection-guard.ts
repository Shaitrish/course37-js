/**
 * Vidstack rejects an internal loader promise with "provider destroyed" when a player is
 * torn down or swaps src mid-load — which happens every time a student switches video.
 * It is benign teardown noise, but it surfaces as an unhandled rejection in the console.
 *
 * Swallow that one rejection (matched by message, nothing else). Note this only stops the
 * BROWSER's default logging: Next's dev overlay registers its own unhandledrejection
 * listener, so "⨯ unhandledRejection: provider destroyed" still prints in `next dev`.
 * It does not appear in production builds.
 */
let installed = false;

export function installVidstackRejectionGuard() {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('unhandledrejection', (event) => {
    const message =
      typeof event.reason === 'string' ? event.reason : event.reason?.message;
    if (message === 'provider destroyed') event.preventDefault();
  });
}
