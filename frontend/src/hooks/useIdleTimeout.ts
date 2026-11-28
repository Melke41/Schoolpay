import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

const LAST_ACTIVE_STORAGE_KEY = 'schoolpay_last_active';
const WARNING_TOAST_ID = 'schoolpay-idle-warning';
const ACTIVITY_EVENTS = [
  'mousemove',
  'keydown',
  'pointerdown',
  'click',
  'scroll',
  'touchstart',
] as const;

const DEFAULT_WARN_AFTER_MS = 14 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;
const DEFAULT_THROTTLE_MS = 5000;
const CHECK_INTERVAL_MS = 1000;

export interface UseIdleTimeoutOptions {
  /** Called once when inactivity reaches timeoutMs. */
  onTimeout: () => void | Promise<void>;
  /** Milliseconds of inactivity before showing the warning toast (default: 14 min). */
  warnAfterMs?: number;
  /** Milliseconds of inactivity before invoking onTimeout (default: 15 min). */
  timeoutMs?: number;
  /** Minimum interval in ms between localStorage writes for activity events (default: 5s). */
  throttleMs?: number;
  /** Enables or disables idle tracking (default: true). */
  enabled?: boolean;
}

export interface UseIdleTimeoutResult {
  /** Whether the inactivity warning toast is currently active. */
  isWarning: boolean;
  /** Resets the idle timer, updates shared storage, and dismisses any warning. */
  resetTimer: () => void;
}

function readLastActive(): number | null {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeLastActive(timestamp: number): void {
  try {
    window.localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(timestamp));
  } catch {
    // Ignore storage quota or private-mode errors; in-memory ref remains active.
  }
}

function removeLastActive(): void {
  try {
    window.localStorage.removeItem(LAST_ACTIVE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

/**
 * Tracks user inactivity across browser tabs via `localStorage` (`schoolpay_last_active`),
 * shows a single dismissible Sonner warning toast at `warnAfterMs`, and triggers
 * `onTimeout` at `timeoutMs`.
 */
export function useIdleTimeout({
  onTimeout,
  warnAfterMs = DEFAULT_WARN_AFTER_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  throttleMs = DEFAULT_THROTTLE_MS,
  enabled = true,
}: UseIdleTimeoutOptions): UseIdleTimeoutResult {
  const [isWarning, setIsWarning] = useState(false);

  const onTimeoutRef = useRef(onTimeout);
  const lastActiveRef = useRef<number>(Date.now());
  const lastWrittenRef = useRef<number>(0);
  const warningShownRef = useRef<boolean>(false);
  const timedOutRef = useRef<boolean>(false);

  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  const clearWarning = useCallback(() => {
    if (warningShownRef.current) {
      warningShownRef.current = false;
      toast.dismiss(WARNING_TOAST_ID);
      setIsWarning(false);
    }
  }, []);

  const recordActivity = useCallback(
    (force = false) => {
      if (!enabled || timedOutRef.current) return;

      const now = Date.now();
      // Bypass throttle while warning is visible so interaction immediately clears it.
      const bypassThrottle = force || warningShownRef.current;

      if (!bypassThrottle && now - lastWrittenRef.current < throttleMs) {
        lastActiveRef.current = now;
        return;
      }

      lastActiveRef.current = now;
      lastWrittenRef.current = now;
      writeLastActive(now);
      clearWarning();
    },
    [enabled, throttleMs, clearWarning],
  );

  const resetTimer = useCallback(() => {
    timedOutRef.current = false;
    recordActivity(true);
  }, [recordActivity]);

  useEffect(() => {
    if (!enabled) {
      timedOutRef.current = false;
      clearWarning();
      return;
    }

    const initialNow = Date.now();
    timedOutRef.current = false;
    warningShownRef.current = false;
    lastActiveRef.current = initialNow;
    lastWrittenRef.current = initialNow;
    writeLastActive(initialNow);

    const evaluateIdleState = () => {
      if (timedOutRef.current) return;

      const storedTimestamp = readLastActive();
      const lastActive =
        storedTimestamp !== null
          ? Math.max(lastActiveRef.current, storedTimestamp)
          : lastActiveRef.current;
      lastActiveRef.current = lastActive;

      const elapsed = Date.now() - lastActive;

      if (elapsed >= timeoutMs) {
        timedOutRef.current = true;
        clearWarning();
        removeLastActive();
        void onTimeoutRef.current();
        return;
      }

      if (elapsed >= warnAfterMs && !warningShownRef.current) {
        warningShownRef.current = true;
        setIsWarning(true);

        const remainingSeconds = Math.max(1, Math.ceil((timeoutMs - elapsed) / 1000));
        const message =
          remainingSeconds >= 59 && timeoutMs - warnAfterMs >= 59_000
            ? 'Inactivity Warning: Your session will automatically lock in 60 seconds.'
            : `Inactivity Warning: Your session will automatically lock in ${remainingSeconds} seconds.`;

        toast.warning(message, {
          id: WARNING_TOAST_ID,
          duration: Infinity,
          action: {
            label: 'Stay Signed In',
            onClick: () => {
              recordActivity(true);
            },
          },
        });
      }
    };

    const handleActivity = () => {
      recordActivity(false);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== LAST_ACTIVE_STORAGE_KEY || !event.newValue) return;

      const remoteTimestamp = Number(event.newValue);
      if (!Number.isFinite(remoteTimestamp) || remoteTimestamp <= 0) return;

      if (remoteTimestamp > lastActiveRef.current) {
        lastActiveRef.current = remoteTimestamp;
        lastWrittenRef.current = remoteTimestamp;
        if (Date.now() - remoteTimestamp < warnAfterMs) {
          clearWarning();
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        evaluateIdleState();
      }
    };

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, handleActivity, { passive: true });
    }
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const intervalId = window.setInterval(evaluateIdleState, CHECK_INTERVAL_MS);

    return () => {
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleActivity);
      }
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalId);
      clearWarning();
    };
  }, [enabled, warnAfterMs, timeoutMs, recordActivity, clearWarning]);

  return { isWarning, resetTimer };
}
