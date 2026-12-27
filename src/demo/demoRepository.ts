import type {
  FavoriteItem,
  ItemForecastRecord,
  PurchaseHistoryEntry,
  ShoppingItem,
} from '@/shared/types/domain';
import { createSeedData, type DemoHouseholdData } from './seedData';

const STORAGE_PREFIX = 'mercado_a_dois_demo_v2_';
const CHANNEL_NAME = 'mercado_a_dois_demo_sync_v2';

type Listener<T> = (items: T[]) => void;

class DemoHouseholdStore {
  private shoppingListeners = new Map<string, Set<Listener<ShoppingItem>>>();
  private favoriteListeners = new Map<string, Set<Listener<FavoriteItem>>>();
  private historyListeners = new Map<string, Set<Listener<PurchaseHistoryEntry>>>();
  private forecastListeners = new Map<string, Set<Listener<ItemForecastRecord>>>();
  private channel: BroadcastChannel | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      if ('BroadcastChannel' in window) {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (event: MessageEvent<{ houseCode?: string }>) => {
          if (event.data?.houseCode) {
            this.notifyAll(event.data.houseCode);
          }
        };
      }

      window.addEventListener('storage', (event) => {
        if (event.key?.startsWith(STORAGE_PREFIX)) {
          const houseCode = event.key.slice(STORAGE_PREFIX.length);
          this.notifyAll(houseCode);
        }
      });
    }
  }

  private getKey(houseCode: string): string {
    return `${STORAGE_PREFIX}${houseCode}`;
  }

  private read(houseCode: string): DemoHouseholdData {
    try {
      const raw = localStorage.getItem(this.getKey(houseCode));
      if (raw) {
        return JSON.parse(raw) as DemoHouseholdData;
      }
    } catch {
      // fallback para seed se corrompido
    }
    const seed = createSeedData();
    this.write(houseCode, seed, false);
    return seed;
  }

  private write(houseCode: string, data: DemoHouseholdData, broadcast = true): void {
    try {
      localStorage.setItem(this.getKey(houseCode), JSON.stringify(data));
    } catch {
      // ignora quota exceeded
    }
    this.notifyAll(houseCode);
    if (broadcast && this.channel) {
      this.channel.postMessage({ houseCode });
    }
  }

  private notifyAll(houseCode: string): void {
    const data = this.read(houseCode);
    this.shoppingListeners.get(houseCode)?.forEach((cb) => cb(data.shoppingItems));
    this.favoriteListeners.get(houseCode)?.forEach((cb) => cb(data.favorites));
    this.historyListeners.get(houseCode)?.forEach((cb) => cb(data.purchaseHistory));
    this.forecastListeners.get(houseCode)?.forEach((cb) => cb(data.itemForecasts));
  }

  subscribeShoppingList(houseCode: string, cb: Listener<ShoppingItem>): () => void {
    if (!this.shoppingListeners.has(houseCode)) {
      this.shoppingListeners.set(houseCode, new Set());
    }
    this.shoppingListeners.get(houseCode)?.add(cb);
    cb(this.read(houseCode).shoppingItems);
    return () => {
      this.shoppingListeners.get(houseCode)?.delete(cb);
    };
  }

  subscribeFavorites(houseCode: string, cb: Listener<FavoriteItem>): () => void {
    if (!this.favoriteListeners.has(houseCode)) {
      this.favoriteListeners.set(houseCode, new Set());
    }
    this.favoriteListeners.get(houseCode)?.add(cb);
    cb(this.read(houseCode).favorites);
    return () => {
      this.favoriteListeners.get(houseCode)?.delete(cb);
    };
  }

  subscribePurchaseHistory(
    houseCode: string,
    cb: Listener<PurchaseHistoryEntry>,
  ): () => void {
    if (!this.historyListeners.has(houseCode)) {
      this.historyListeners.set(houseCode, new Set());
    }
    this.historyListeners.get(houseCode)?.add(cb);
    cb(this.read(houseCode).purchaseHistory);
    return () => {
      this.historyListeners.get(houseCode)?.delete(cb);
    };
  }

  subscribeForecasts(houseCode: string, cb: Listener<ItemForecastRecord>): () => void {
    if (!this.forecastListeners.has(houseCode)) {
      this.forecastListeners.set(houseCode, new Set());
    }
    this.forecastListeners.get(houseCode)?.add(cb);
    cb(this.read(houseCode).itemForecasts);
    return () => {
      this.forecastListeners.get(houseCode)?.delete(cb);
    };
  }

  async upsertShoppingItem(houseCode: string, item: ShoppingItem): Promise<void> {
    const data = this.read(houseCode);
    const idx = data.shoppingItems.findIndex((i) => i.id === item.id);
    if (idx >= 0) {
      data.shoppingItems[idx] = item;
    } else {
      data.shoppingItems.unshift(item);
    }
    this.write(houseCode, data);
  }

  async toggleShoppingItemCheck(
    houseCode: string,
    itemId: string,
    payload: {
      checked: boolean;
      checkedBy: string | null;
      checkedAt: string | null;
      updatedAt: string;
    },
  ): Promise<void> {
    const data = this.read(houseCode);
    data.shoppingItems = data.shoppingItems.map((i) =>
      i.id === itemId
        ? {
            ...i,
            checked: payload.checked,
            checkedBy: payload.checkedBy,
            checkedAt: payload.checkedAt,
            updatedAt: payload.updatedAt,
          }
        : i,
    );
    this.write(houseCode, data);
  }

  async updateShoppingItemFields(
    houseCode: string,
    itemId: string,
    payload: {
      name: string;
      normalizedName: string;
      quantity: number;
      unit: ShoppingItem['unit'];
      category: ShoppingItem['category'];
      updatedAt: string;
    },
  ): Promise<void> {
    const data = this.read(houseCode);
    data.shoppingItems = data.shoppingItems.map((i) =>
      i.id === itemId ? { ...i, ...payload } : i,
    );
    this.write(houseCode, data);
  }

  async updateScannedShoppingItem(
    houseCode: string,
    itemId: string,
    payload: {
      quantity: number;
      unit: ShoppingItem['unit'];
      unitPrice: number;
      checked: boolean;
      checkedBy: string;
      checkedAt: string;
      updatedAt: string;
    },
  ): Promise<void> {
    const data = this.read(houseCode);
    data.shoppingItems = data.shoppingItems.map((i) =>
      i.id === itemId ? { ...i, ...payload } : i,
    );
    this.write(houseCode, data);
  }

  async deleteShoppingItem(houseCode: string, itemId: string): Promise<void> {
    const data = this.read(houseCode);
    data.shoppingItems = data.shoppingItems.filter((i) => i.id !== itemId);
    this.write(houseCode, data);
  }

  async removeShoppingItems(houseCode: string, itemIds: string[]): Promise<void> {
    const idSet = new Set(itemIds);
    const data = this.read(houseCode);
    data.shoppingItems = data.shoppingItems.filter((i) => !idSet.has(i.id));
    this.write(houseCode, data);
  }

  async upsertFavorite(houseCode: string, fav: FavoriteItem): Promise<void> {
    const data = this.read(houseCode);
    const idx = data.favorites.findIndex(
      (f) => f.id === fav.id || f.normalizedName === fav.normalizedName,
    );
    if (idx >= 0) {
      data.favorites[idx] = { ...data.favorites[idx], ...fav };
    } else {
      data.favorites.unshift(fav);
    }
    this.write(houseCode, data);
  }

  async deleteFavorite(houseCode: string, favoriteId: string): Promise<void> {
    const data = this.read(houseCode);
    data.favorites = data.favorites.filter((f) => f.id !== favoriteId);
    this.write(houseCode, data);
  }

  async addPurchaseHistoryEntries(
    houseCode: string,
    entries: PurchaseHistoryEntry[],
  ): Promise<void> {
    const data = this.read(houseCode);
    data.purchaseHistory = [...entries, ...data.purchaseHistory];
    this.write(houseCode, data);
  }

  async updatePurchaseHistoryPrice(
    houseCode: string,
    entryId: string,
    payload: {
      price: number;
      unitPrice: number;
      quantity?: number;
      unit?: PurchaseHistoryEntry['unit'];
    },
  ): Promise<void> {
    const data = this.read(houseCode);
    data.purchaseHistory = data.purchaseHistory.map((e) =>
      e.id === entryId
        ? {
            ...e,
            price: payload.price,
            unitPrice: payload.unitPrice,
            quantity:
              payload.quantity && payload.quantity > 0
                ? payload.quantity
                : e.quantity,
            unit: payload.unit ?? e.unit,
          }
        : e,
    );
    this.write(houseCode, data);
  }

  async removePurchaseHistoryEntries(
    houseCode: string,
    entryIds: string[],
  ): Promise<void> {
    if (entryIds.length === 0) return;
    const idSet = new Set(entryIds);
    const data = this.read(houseCode);
    data.purchaseHistory = data.purchaseHistory.filter((e) => !idSet.has(e.id));
    this.write(houseCode, data);
  }

  async upsertForecasts(
    houseCode: string,
    forecasts: ItemForecastRecord[],
  ): Promise<void> {
    const data = this.read(houseCode);
    for (const forecast of forecasts) {
      const idx = data.itemForecasts.findIndex(
        (f) => f.canonicalName === forecast.canonicalName,
      );
      if (idx >= 0) {
        data.itemForecasts[idx] = forecast;
      } else {
        data.itemForecasts.push(forecast);
      }
    }
    this.write(houseCode, data);
  }

  async resetDemo(houseCode: string): Promise<void> {
    const seed = createSeedData();
    this.write(houseCode, seed);
  }
}

export const demoRepository = new DemoHouseholdStore();
