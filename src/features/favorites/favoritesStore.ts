import { create } from 'zustand';
import type { FavoriteItem } from '@/shared/types/domain';
import {
  getHouseholdRepository,
  type StorageMode,
} from '@/shared/services/householdRepository';
import { normalizeText } from '@/shared/utils/normalizeText';

interface FavoritesState {
  favorites: FavoriteItem[];
  isLoading: boolean;
  setFavorites: (favorites: FavoriteItem[]) => void;
  setLoading: (loading: boolean) => void;
  upsertFavorite: (params: {
    houseCode: string;
    mode: StorageMode;
    favorite: Omit<FavoriteItem, 'normalizedName' | 'updatedAt'>;
  }) => Promise<void>;
  deleteFavorite: (params: {
    houseCode: string;
    mode: StorageMode;
    favoriteId: string;
  }) => Promise<void>;
}

export const useFavoritesStore = create<FavoritesState>((set) => ({
  favorites: [],
  isLoading: true,
  setFavorites: (favorites) => set({ favorites, isLoading: false }),
  setLoading: (isLoading) => set({ isLoading }),

  upsertFavorite: async ({ houseCode, mode, favorite }) => {
    const repo = getHouseholdRepository(mode);
    const full: FavoriteItem = {
      ...favorite,
      name: favorite.name.trim(),
      normalizedName: normalizeText(favorite.name),
      updatedAt: new Date().toISOString(),
    };
    await repo.upsertFavorite(houseCode, full);
  },

  deleteFavorite: async ({ houseCode, mode, favoriteId }) => {
    const repo = getHouseholdRepository(mode);
    await repo.deleteFavorite(houseCode, favoriteId);
  },
}));
