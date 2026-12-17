const LOCK_PREFIX = 'fbs-cross-tab-lock:';
const DEFAULT_TTL_MS = 10_000;
const DEFAULT_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 50;
export const AUTH_REFRESH_LOCK_NAME = 'fbs-auth-refresh-lock';

interface Lease {
  ownerId: string;
  expiresAt: number;
}

function storageKey(lockName: string): string {
  return `${LOCK_PREFIX}${lockName}`;
}

function readLease(key: string): Lease | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null || raw === '') return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const lease = parsed as Lease;
    if (typeof lease.ownerId !== 'string' || typeof lease.expiresAt !== 'number') return null;
    return lease;
  } catch {
    return null;
  }
}

function writeLease(key: string, lease: Lease): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(lease));
    return true;
  } catch {
    return false;
  }
}

function removeLease(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // storage blocked or quota exceeded; ignore
  }
}

function lockState(key: string, ownerId: string): { locked: boolean; owned: boolean } {
  const lease = readLease(key);
  if (!lease) return { locked: false, owned: false };
  if (Date.now() >= lease.expiresAt) return { locked: false, owned: false };
  return { locked: true, owned: lease.ownerId === ownerId };
}

function waitForLockChange(key: string, intervalMs: number): Promise<void> {
  return new Promise((resolve) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) {
        cleanup();
        resolve();
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, intervalMs);
    function cleanup() {
      clearTimeout(timer);
      window.removeEventListener('storage', onStorage);
    }
    window.addEventListener('storage', onStorage);
  });
}

/**
 * Cross-tab mutual exclusion for a named lock.
 *
 * Primary: Web Locks API (`navigator.locks.request`) when the browser supports it.
 * Fallback: `localStorage` lease with TTL (default 10s to avoid deadlocks when a
 * tab crashes) combined with `storage` event / short polling for environments
 * without Web Locks (e.g. jsdom, older browsers).
 *
 * All `localStorage` accesses are wrapped in `try/catch` so a blocked or
 * corrupted storage never crashes the caller.
 */
export async function withCrossTabLock<T>(
  lockName: string,
  fn: () => Promise<T>,
  options: { ttlMs?: number; timeoutMs?: number } = {},
): Promise<T> {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  // Primary: Web Locks API (real browsers).
  const navLocks =
    typeof navigator !== 'undefined' ? (navigator as { locks?: LockManager }).locks : undefined;
  if (navLocks) {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort(new Error(`Timeout acquiring cross-tab lock: ${lockName}`));
    }, timeoutMs);

    try {
      return await navLocks.request(
        lockName,
        { signal: controller.signal },
        async (lock: Lock | null) => {
          clearTimeout(timer);
          if (!lock) {
            throw new Error(`Failed to acquire cross-tab lock: ${lockName}`);
          }
          return await fn();
        },
      );
    } finally {
      clearTimeout(timer);
    }
  }

  // Fallback: localStorage lease (jsdom / older browsers).
  const key = storageKey(lockName);
  const ownerId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const state = lockState(key, ownerId);
    if (!state.locked) {
      const lease: Lease = { ownerId, expiresAt: Date.now() + ttlMs };
      if (!writeLease(key, lease)) {
        // Storage is blocked or unavailable (e.g., Safari Private Mode);
        // execute directly rather than spinning until timeout.
        return await fn();
      }
      // Confirm we still own it (compare-and-set style guard against races).
      if (lockState(key, ownerId).owned) {
        try {
          return await fn();
        } finally {
          const current = readLease(key);
          if (current && current.ownerId === ownerId) {
            removeLease(key);
          }
        }
      }
      // Lost the race to another tab; fall through to the wait loop.
    }

    if (Date.now() >= deadline) {
      throw new Error(`Timeout acquiring cross-tab lock: ${lockName}`);
    }

    await waitForLockChange(key, POLL_INTERVAL_MS);
  }
}
