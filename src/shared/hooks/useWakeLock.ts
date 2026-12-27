import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Mantém a tela do celular acesa durante as compras no supermercado
 * usando a Screen Wake Lock API (suportada no Chrome/Android PWA).
 */
export function useWakeLock() {
  const isSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    Boolean(navigator.wakeLock);

  const [isActive, setIsActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const desiredRef = useRef(false);

  const requestLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.wakeLock) return false;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setIsActive(true);
      sentinel.addEventListener('release', () => {
        setIsActive(false);
        sentinelRef.current = null;
      });
      return true;
    } catch {
      setIsActive(false);
      return false;
    }
  }, []);

  const releaseLock = useCallback(async () => {
    desiredRef.current = false;
    if (sentinelRef.current && !sentinelRef.current.released) {
      try {
        await sentinelRef.current.release();
      } catch {
        // Ignora erro se já liberado pelo sistema
      }
    }
    sentinelRef.current = null;
    setIsActive(false);
  }, []);

  const toggle = useCallback(async () => {
    if (isActive || desiredRef.current) {
      await releaseLock();
      return false;
    }
    desiredRef.current = true;
    return requestLock();
  }, [isActive, releaseLock, requestLock]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && desiredRef.current && !sentinelRef.current) {
        void requestLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release();
      }
    };
  }, [requestLock]);

  return { isSupported, isActive, toggle, release: releaseLock };
}
