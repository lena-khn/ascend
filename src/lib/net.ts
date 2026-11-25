// Network requests that can't hang forever (pure, unit-tested in tests/net.test.ts).
//
// React Native's Android networking has no connect/read timeouts at all, so a request that goes
// out at a bad moment (e.g. the instant the app comes back from the Google sign-in browser, before
// Android has given it network access again) can wait forever. That left people on "Signing you
// in…" with the sign-in code never reaching Supabase. Every auth and database request now gets a
// time limit, and auth requests that never got an answer are retried.

type Fetch = typeof fetch;

/** Time limit (ms) for a request to this URL, or null for none (uploads, functions, realtime). */
export function timeLimitFor(url: string): number | null {
  if (url.includes('/auth/v1/')) return 15_000;
  if (url.includes('/rest/v1/')) return 30_000;
  return null;
}

/** Auth requests are retried when no answer arrived at all (never when the server did answer). */
export const retriesFor = (url: string) => (url.includes('/auth/v1/') ? 2 : 0);

const urlOf = (input: unknown) =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;

/** A fetch that gives up after `timeLimitFor(url)` and retries auth requests that got no answer. */
export function withTimeouts(base: Fetch, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))): Fetch {
  return async (input, init) => {
    const url = urlOf(input);
    const limit = timeLimitFor(url);
    if (limit == null) return base(input, init);
    const retries = retriesFor(url);
    for (let attempt = 0; ; attempt++) {
      const ctrl = new AbortController();
      const outer = init?.signal;
      if (outer?.aborted) ctrl.abort(outer.reason);
      const onOuter = () => ctrl.abort(outer?.reason);
      outer?.addEventListener('abort', onOuter);
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, limit);
      try {
        return await base(input, { ...init, signal: ctrl.signal });
      } catch (e) {
        // The caller cancelled, or we're out of tries: report it (as a timeout when it was one).
        if (outer?.aborted || attempt >= retries) {
          if (timedOut) throw new TypeError(`Network request timed out after ${limit / 1000} s`);
          throw e;
        }
        await wait(500 * (attempt + 1));
      } finally {
        clearTimeout(timer);
        outer?.removeEventListener('abort', onOuter);
      }
    }
  };
}
