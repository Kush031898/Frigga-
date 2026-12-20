import { useEffect, useRef } from 'react';

/**
 * Conditionally polls `callback` only while `enabled` is true (e.g., at least
 * one visible deployment is Queued or Running). Uses recursive timeouts so
 * slow requests can never stack duplicate concurrent polls.
 */
export function useDeploymentPolling(enabled, callback, intervalMs = 2000) {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return undefined;

    let cancelled = false;
    let timerId;

    const scheduleNext = () => {
      timerId = window.setTimeout(async () => {
        if (cancelled) return;
        try {
          await callbackRef.current();
        } finally {
          if (!cancelled) {
            scheduleNext();
          }
        }
      }, intervalMs);
    };

    scheduleNext();

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [enabled, intervalMs]);
}
