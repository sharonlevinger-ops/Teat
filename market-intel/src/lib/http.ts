import "server-only";

const DEFAULT_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly status: number | null,
    public readonly url: string,
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

interface FetchOpts {
  timeoutMs?: number;
  headers?: Record<string, string>;
}

async function doFetch(url: string, opts: FetchOpts): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": DEFAULT_UA, Accept: "*/*", ...opts.headers },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
      cache: "no-store",
    });
  } catch (err) {
    throw new UpstreamError(`network error: ${(err as Error).message}`, null, url);
  }
  if (!res.ok) throw new UpstreamError(`HTTP ${res.status}`, res.status, url);
  return res;
}

export async function fetchJson<T>(url: string, opts: FetchOpts = {}): Promise<T> {
  const res = await doFetch(url, { ...opts, headers: { Accept: "application/json", ...opts.headers } });
  return (await res.json()) as T;
}

export async function fetchText(url: string, opts: FetchOpts = {}): Promise<string> {
  const res = await doFetch(url, opts);
  return res.text();
}

/** Tries each URL in order and returns the first success. */
export async function fetchJsonFirst<T>(urls: string[], opts: FetchOpts = {}): Promise<T> {
  let lastErr: unknown = null;
  for (const u of urls) {
    try {
      return await fetchJson<T>(u, opts);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("all upstreams failed");
}
