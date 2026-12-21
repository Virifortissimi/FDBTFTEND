/** Where sign-in and sign-up go when there is no usable `?redirect=`. */
export const DEFAULT_POST_AUTH_PATH = '/dashboard';

const PROBE_ORIGIN = 'https://foodbot.invalid';

/**
 * Returns `value` when it is a path inside this app, otherwise `fallback`.
 *
 * `?redirect=` comes from the URL, so anyone can set it. Only same-origin paths are accepted:
 * no scheme (`https:`, `javascript:`), no protocol-relative `//host`, no backslashes (browsers
 * read `/\host` as `//host`) and no control characters. `/` and `/home` mean "the default page".
 */
export function safeInternalRedirect(value: string | null | undefined, fallback = DEFAULT_POST_AUTH_PATH): string {
  const candidate = (value ?? '').trim();
  if (!candidate || candidate === '/' || candidate === '/home') {
    return fallback;
  }

  // eslint-disable-next-line no-control-regex
  if (!candidate.startsWith('/') || candidate.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(candidate)) {
    return fallback;
  }

  try {
    const url = new URL(candidate, PROBE_ORIGIN);
    if (url.origin !== PROBE_ORIGIN) {
      return fallback;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
