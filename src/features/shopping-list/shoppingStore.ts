import { create } from 'zustand';
import { useForecastStore } from '@/features/forecast/historyStore';
import { processCompletedPurchaseForecasts } from '@/features/forecast/services/forecastService';
import {
  getHouseholdRepository,
  type StorageMode,
} from '@/shared/services/householdRepository';
import type {
  CategoryId,
  FavoriteItem,
  ShoppingItem,
  UnitType,
} from '@/shared/types/domain';
import { normalizeText } from '@/shared/utils/normalizeText';

export interface NewShoppingItemInput {
  name: string;
  category: CategoryId;
  quantity: number;
  unit: UnitType;
  unitPrice: number;
}

interface ShoppingState {
  items: ShoppingItem[];
  isLoading: boolean;
  setItems: (items: ShoppingItem[]) => void;
  setLoading: (loading: boolean) => void;
  addItem: (params: {
    houseCode: string;
    mode: StorageMode;
    userName: string;
    input: NewShoppingItemInput;
  }) => Promise<{ merged: boolean; item: ShoppingItem }>;
  updateItemPrice: (params: {
    houseCode: string;
    mode: StorageMode;
    item: ShoppingItem;
    unitPrice: number;
  }) => Promise<void>;
  updateItemDetails: (params: {
    houseCode: string;
    mode: StorageMode;
    itemId: string;
    name: string;
    quantity: number;
    unit: UnitType;
    category: CategoryId;
  }) => Promise<void>;
  confirmScannedMatch: (params: {
    houseCode: string;
    mode: StorageMode;
    itemId: string;
    quantity: number;
    unit: UnitType;
    unitPrice: number;
    userName: string;
  }) => Promise<void>;
  addScannedItemToCart: (params: {
    houseCode: string;
    mode: StorageMode;
    userName: string;
    name: string;
    category: CategoryId;
    quantity: number;
    unit: UnitType;
    unitPrice: number;
  }) => Promise<ShoppingItem>;
  toggleCheck: (params: {
    houseCode: string;
    mode: StorageMode;
    item: ShoppingItem;
    userName: string;
  }) => Promise<void>;
  deleteItem: (params: {
    houseCode: string;
    mode: StorageMode;
    itemId: string;
  }) => Promise<void>;
  finishPurchase: (params: {
    houseCode: string;
    mode: StorageMode;
    userName: string;
  }) => Promise<{ itemCount: number; forecastsUpdated: number; usedAi: boolean } | null>;
}

export const useShoppingStore = create<ShoppingState>((set, get) => ({
  items: [],
  isLoading: true,

  setItems: (items) => set({ items, isLoading: false }),
  setLoading: (isLoading) => set({ isLoading }),

  addItem: async ({ houseCode, mode, userName, input }) => {
    const repo = getHouseholdRepository(mode);
    const normalized = normalizeText(input.name);
    const now = new Date().toISOString();

    const existing = get().items.find(
      (i) => i.normalizedName === normalized && !i.checked,
    );

    if (existing) {
      const updated: ShoppingItem = {
        ...existing,
        quantity: Number((existing.quantity + input.quantity).toFixed(2)),
        unitPrice: input.unitPrice > 0 ? input.unitPrice : existing.unitPrice,
        updatedAt: now,
      };
      // Atualização otimista
      set({
        items: get().items.map((i) => (i.id === existing.id ? updated : i)),
      });
      repo.upsertShoppingItem(houseCode, updated).catch((err) => {
        console.error('[Firestore] Erro ao atualizar quantidade do item:', err);
      });
      return { merged: true, item: updated };
    }

    const newItem: ShoppingItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.trim(),
      normalizedName: normalized,
      category: input.category,
      quantity: input.quantity > 0 ? input.quantity : 1,
      unit: input.unit,
      unitPrice: input.unitPrice >= 0 ? input.unitPrice : 0,
      checked: false,
      addedBy: userName,
      checkedBy: null,
      checkedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    // Atualização otimista imediata na UI
    set({ items: [newItem, ...get().items] });
    repo.upsertShoppingItem(houseCode, newItem).catch((err) => {
      console.error('[Firestore] Erro ao adicionar item:', err);
    });

    // Requisito 4C: Todo item novo adicionado é salvo automaticamente em favorites (sem duplicatas por nome normalizado)
    const fav: FavoriteItem = {
      id: `fav-${normalized.replace(/\s+/g, '-')}`,
      name: newItem.name,
      normalizedName: normalized,
      category: newItem.category,
      defaultQuantity: newItem.quantity,
      unit: newItem.unit,
      lastPrice: newItem.unitPrice,
      updatedAt: now,
    };
    void repo.upsertFavorite(houseCode, fav);

    return { merged: false, item: newItem };
  },

  updateItemPrice: async ({ houseCode, mode, item, unitPrice }) => {
    const updated: ShoppingItem = {
      ...item,
      unitPrice: Math.max(0, unitPrice),
      updatedAt: new Date().toISOString(),
    };
    // Atualização otimista
    set({
      items: get().items.map((i) => (i.id === item.id ? updated : i)),
    });
    const repo = getHouseholdRepository(mode);
    repo.upsertShoppingItem(houseCode, updated).catch((err) => {
      console.error('[Firestore] Erro ao salvar preço do item:', err);
    });
  },

  updateItemDetails: async ({
    houseCode,
    mode,
    itemId,
    name,
    quantity,
    unit,
    category,
  }) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    const payload = {
      name: trimmed,
      normalizedName: normalizeText(trimmed),
      quantity: quantity > 0 ? quantity : 1,
      unit,
      category,
      updatedAt: now,
    };

    // Atualização otimista preservando checked, checkedBy, checkedAt, unitPrice e addedBy
    set({
      items: get().items.map((i) =>
        i.id === itemId ? { ...i, ...payload } : i,
      ),
    });

    const repo = getHouseholdRepository(mode);
    try {
      await repo.updateShoppingItemFields(houseCode, itemId, payload);
    } catch (err) {
      console.error('[Firestore] Erro ao editar item:', err);
    }
  },

  confirmScannedMatch: async ({
    houseCode,
    mode,
    itemId,
    quantity,
    unit,
    unitPrice,
    userName,
  }) => {
    const now = new Date().toISOString();
    const payload = {
      quantity: quantity > 0 ? quantity : 1,
      unit,
      unitPrice: Math.max(0, unitPrice),
      checked: true,
      checkedBy: userName,
      checkedAt: now,
      updatedAt: now,
    };

    // Atualização otimista imediata
    set({
      items: get().items.map((i) =>
        i.id === itemId ? { ...i, ...payload } : i,
      ),
    });

    const repo = getHouseholdRepository(mode);
    try {
      await repo.updateScannedShoppingItem(houseCode, itemId, payload);
    } catch (err) {
      console.error('[Firestore] Erro ao confirmar item escaneado:', err);
    }
  },

  addScannedItemToCart: async ({
    houseCode,
    mode,
    userName,
    name,
    category,
    quantity,
    unit,
    unitPrice,
  }) => {
    const repo = getHouseholdRepository(mode);
    const trimmed = name.trim();
    const normalized = normalizeText(trimmed);
    const now = new Date().toISOString();

    const newItem: ShoppingItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      normalizedName: normalized,
      category,
      quantity: quantity > 0 ? quantity : 1,
      unit,
      unitPrice: Math.max(0, unitPrice),
      checked: true,
      addedBy: userName,
      checkedBy: userName,
      checkedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    // Atualização otimista imediata
    set({ items: [newItem, ...get().items] });
    repo.upsertShoppingItem(houseCode, newItem).catch((err) => {
      console.error('[Firestore] Erro ao adicionar item escaneado:', err);
    });

    // Salva nos Favoritos sem duplicar
    const fav: FavoriteItem = {
      id: `fav-${normalized.replace(/\s+/g, '-')}`,
      name: newItem.name,
      normalizedName: normalized,
      category: newItem.category,
      defaultQuantity: newItem.quantity,
      unit: newItem.unit,
      lastPrice: newItem.unitPrice,
      updatedAt: now,
    };
    repo.upsertFavorite(houseCode, fav).catch((err) => {
      console.error('[Firestore] Erro ao salvar favorito do scanner:', err);
    });

    return newItem;
  },

  toggleCheck: async ({ houseCode, mode, item, userName }) => {
    const now = new Date().toISOString();
    const nextChecked = !item.checked;
    const checkedBy = nextChecked ? userName : null;
    const checkedAt = nextChecked ? now : null;
    const updated: ShoppingItem = {
      ...item,
      checked: nextChecked,
      checkedBy,
      checkedAt,
      updatedAt: now,
    };
    // Atualização otimista imediata
    set({
      items: get().items.map((i) => (i.id === item.id ? updated : i)),
    });
    const repo = getHouseholdRepository(mode);
    try {
      await repo.toggleShoppingItemCheck(houseCode, item.id, {
        checked: nextChecked,
        checkedBy,
        checkedAt,
        updatedAt: now,
      });
    } catch (err) {
      console.error('[Firestore] Erro ao marcar/desmarcar item:', err);
    }
  },

  deleteItem: async ({ houseCode, mode, itemId }) => {
    // Atualização otimista imediata
    set({
      items: get().items.filter((i) => i.id !== itemId),
    });
    const repo = getHouseholdRepository(mode);
    void repo.deleteShoppingItem(houseCode, itemId);
  },

  finishPurchase: async ({ houseCode, mode, userName }) => {
    const checkedItems = get().items.filter((i) => i.checked);
    if (checkedItems.length === 0) return null;

    const checkedIds = checkedItems.map((i) => i.id);
    const idSet = new Set(checkedIds);

    // Atualização otimista: remove apenas os comprados (mantém não encontrados)
    set({
      items: get().items.filter((i) => !idSet.has(i.id)),
    });

    const repo = getHouseholdRepository(mode);
    await repo.removeShoppingItems(houseCode, checkedIds);

    const { history, forecasts } = useForecastStore.getState();
    const forecastResult = await processCompletedPurchaseForecasts({
      houseCode,
      mode,
      purchasedItems: checkedItems,
      purchasedBy: userName,
      existingHistory: history,
      existingForecasts: forecasts,
    });

    return {
      itemCount: checkedItems.length,
      forecastsUpdated: forecastResult.updatedCount,
      usedAi: forecastResult.usedAi,
    };
  },
}));
