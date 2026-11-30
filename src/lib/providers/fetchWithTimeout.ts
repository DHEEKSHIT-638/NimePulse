export interface FetchWithTimeoutOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
  label?: string;
}

const providerCooldowns = new Map<string, number>();

export function isProviderInCooldown(providerKey: string): boolean {
  const until = providerCooldowns.get(providerKey);
  if (!until) return false;
  if (Date.now() > until) {
    providerCooldowns.delete(providerKey);
    return false;
  }
  return true;
}

export function markProviderFailure(providerKey: string, cooldownMs: number = 60_000): void {
  providerCooldowns.set(providerKey, Date.now() + cooldownMs);
}

export function resetProviderCooldowns(): void {
  providerCooldowns.clear();
}

export function formatErrorSummary(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  return String(err);
}

/**
 * Fetches an external resource with bounded timeout, safe AbortController cleanup,
 * descriptive timeout errors (instead of raw DOMException AbortError objects), and
 * optional retry on transient timeouts/network glitches.
 */
export async function fetchWithTimeout(
  url: string,
  options: FetchWithTimeoutOptions = {}
): Promise<Response> {
  const {
    timeoutMs = 7000,
    retries = 1,
    label = 'Upstream',
    signal: callerSignal,
    ...fetchInit
  } = options;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    let timedOut = false;

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onCallerAbort = () => controller.abort();
    if (callerSignal) {
      if (callerSignal.aborted) {
        clearTimeout(timeoutId);
        throw new Error(`${label} request cancelled by caller`);
      }
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }

    try {
      const response = await fetch(url, {
        ...fetchInit,
        signal: controller.signal
      });
      return response;
    } catch (err: unknown) {
      if (callerSignal?.aborted && !timedOut) {
        throw new Error(`${label} request cancelled`);
      }

      const errName = err instanceof Error ? err.name : '';
      if (timedOut || errName === 'AbortError' || errName === 'TimeoutError') {
        lastError = new Error(`${label} request timed out after ${timeoutMs}ms`);
      } else {
        lastError = err instanceof Error ? err : new Error(String(err));
      }

      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timeoutId);
      if (callerSignal) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }
    }
  }

  throw lastError || new Error(`${label} request failed`);
}
