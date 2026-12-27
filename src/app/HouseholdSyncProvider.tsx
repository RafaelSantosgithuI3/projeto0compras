import { useEffect, type ReactNode } from 'react';
import { useSessionStore } from '@/features/auth/sessionStore';
import { useFavoritesStore } from '@/features/favorites/favoritesStore';
import { useForecastStore } from '@/features/forecast/historyStore';
import { useShoppingStore } from '@/features/shopping-list/shoppingStore';
import { useToastStore } from '@/shared/components/Toast';
import { getHouseholdRepository } from '@/shared/services/householdRepository';

interface HouseholdSyncProviderProps {
  children: ReactNode;
}

export function HouseholdSyncProvider({ children }: HouseholdSyncProviderProps) {
  const { isAuthenticated, houseCode, mode } = useSessionStore();
  const setShoppingItems = useShoppingStore((s) => s.setItems);
  const setShoppingLoading = useShoppingStore((s) => s.setLoading);
  const setFavorites = useFavoritesStore((s) => s.setFavorites);
  const setFavoritesLoading = useFavoritesStore((s) => s.setLoading);
  const setHistory = useForecastStore((s) => s.setHistory);
  const setForecasts = useForecastStore((s) => s.setForecasts);
  const setForecastLoading = useForecastStore((s) => s.setLoading);
  const showToast = useToastStore((s) => s.showToast);

  useEffect(() => {
    if (!isAuthenticated || !houseCode) return;

    const repo = getHouseholdRepository(mode);
    setShoppingLoading(true);
    setFavoritesLoading(true);
    setForecastLoading(true);

    const handleSyncError = (err: Error) => {
      showToast(`Erro de sincronização: ${err.message}`, 'error');
    };

    const unsubShopping = repo.subscribeShoppingList(
      houseCode,
      setShoppingItems,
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
      unsubShopping();
      unsubFavorites();
      unsubHistory();
      unsubForecasts();
    };
  }, [
    isAuthenticated,
    houseCode,
    mode,
    setShoppingItems,
    setShoppingLoading,
    setFavorites,
    setFavoritesLoading,
    setHistory,
    setForecasts,
    setForecastLoading,
    showToast,
  ]);

  return <>{children}</>;
}
