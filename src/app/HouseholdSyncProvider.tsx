import { useEffect, useRef, type ReactNode } from 'react';
import { useSessionStore } from '@/features/auth/sessionStore';
import { useFavoritesStore } from '@/features/favorites/favoritesStore';
import { useForecastStore } from '@/features/forecast/historyStore';
import { useShoppingStore } from '@/features/shopping-list/shoppingStore';
import { useToastStore } from '@/shared/components/Toast';
import {
  flushPendingSync,
  getHouseholdRepository,
} from '@/shared/services/householdRepository';
import { useSyncStore } from './syncStore';

interface HouseholdSyncProviderProps {
  children: ReactNode;
}

export function HouseholdSyncProvider({ children }: HouseholdSyncProviderProps) {
  const { isAuthenticated, houseCode, mode } = useSessionStore();
  const { syncVersion, triggerResync, setSyncing } = useSyncStore();

  const setShoppingItems = useShoppingStore((s) => s.setItems);
  const setShoppingLoading = useShoppingStore((s) => s.setLoading);
  const setFavorites = useFavoritesStore((s) => s.setFavorites);
  const setFavoritesLoading = useFavoritesStore((s) => s.setLoading);
  const setHistory = useForecastStore((s) => s.setHistory);
  const setForecasts = useForecastStore((s) => s.setForecasts);
  const setForecastLoading = useForecastStore((s) => s.setLoading);
  const showToast = useToastStore((s) => s.showToast);

  const lastAutoResyncRef = useRef<number>(0);

  // Reconexão automática para destravar conexões congeladas no 5G
  useEffect(() => {
    if (!isAuthenticated || !houseCode) return;

    const scheduleAutoResync = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const now = Date.now();
      if (now - lastAutoResyncRef.current < 1500) return;
      lastAutoResyncRef.current = now;
      triggerResync();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleAutoResync();
      }
    };

    const handleOnline = () => {
      scheduleAutoResync();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, [isAuthenticated, houseCode, triggerResync]);

  // Assinatura dos listeners em tempo real (reiniciada sempre que syncVersion mudar)
  useEffect(() => {
    if (!isAuthenticated || !houseCode) return;

    const repo = getHouseholdRepository(mode);

    // Só exibe skeleton na carga inicial, não em reconexões em segundo plano
    if (syncVersion === 0) {
      setShoppingLoading(true);
      setFavoritesLoading(true);
      setForecastLoading(true);
    } else {
      void flushPendingSync(mode);
    }

    const handleSyncError = (err: Error) => {
      console.error('[Sync] Erro no listener:', err);
      setSyncing(false);
      showToast(`Erro de sincronização: ${err.message}`, 'error');
    };

    const stopSpinnerTimer = window.setTimeout(() => {
      setSyncing(false);
    }, 1200);

    const unsubShopping = repo.subscribeShoppingList(
      houseCode,
      (items) => {
        setShoppingItems(items);
        setSyncing(false);
      },
      handleSyncError,
    );
    const unsubFavorites = repo.subscribeFavorites(
      houseCode,
      setFavorites,
      handleSyncError,
    );
    const unsubHistory = repo.subscribePurchaseHistory(
      houseCode,
      setHistory,
      handleSyncError,
    );
    const unsubForecasts = repo.subscribeForecasts(
      houseCode,
      setForecasts,
      handleSyncError,
    );

    return () => {
      window.clearTimeout(stopSpinnerTimer);
      unsubShopping();
      unsubFavorites();
      unsubHistory();
      unsubForecasts();
    };
  }, [
    isAuthenticated,
    houseCode,
    mode,
    syncVersion,
    setShoppingItems,
    setShoppingLoading,
    setFavorites,
    setFavoritesLoading,
    setHistory,
    setForecasts,
    setForecastLoading,
    setSyncing,
    showToast,
  ]);

  return <>{children}</>;
}
