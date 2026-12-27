import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  waitForPendingWrites,
  writeBatch,
} from 'firebase/firestore';
import { getFirestoreDb } from '@/config/firebase';
import { demoRepository } from '@/demo/demoRepository';
import {
  FavoriteItemSchema,
  ItemForecastRecordSchema,
  PurchaseHistoryEntrySchema,
  ShoppingItemSchema,
  type FavoriteItem,
  type ItemForecastRecord,
  type PurchaseHistoryEntry,
  type ShoppingItem,
} from '@/shared/types/domain';

export type StorageMode = 'demo' | 'firebase';

export interface HouseholdRepository {
  subscribeShoppingList: (
    houseCode: string,
    onData: (items: ShoppingItem[]) => void,
    onError?: (err: Error) => void,
  ) => () => void;
  subscribeFavorites: (
    houseCode: string,
    onData: (items: FavoriteItem[]) => void,
    onError?: (err: Error) => void,
  ) => () => void;
  subscribePurchaseHistory: (
    houseCode: string,
    onData: (entries: PurchaseHistoryEntry[]) => void,
    onError?: (err: Error) => void,
  ) => () => void;
  subscribeForecasts: (
    houseCode: string,
    onData: (forecasts: ItemForecastRecord[]) => void,
    onError?: (err: Error) => void,
  ) => () => void;
  upsertShoppingItem: (houseCode: string, item: ShoppingItem) => Promise<void>;
  toggleShoppingItemCheck: (
    houseCode: string,
    itemId: string,
    payload: {
      checked: boolean;
      checkedBy: string | null;
      checkedAt: string | null;
      updatedAt: string;
    },
  ) => Promise<void>;
  updateShoppingItemFields: (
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
  ) => Promise<void>;
  updateScannedShoppingItem: (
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
  ) => Promise<void>;
  deleteShoppingItem: (houseCode: string, itemId: string) => Promise<void>;
  removeShoppingItems: (houseCode: string, itemIds: string[]) => Promise<void>;
  upsertFavorite: (houseCode: string, fav: FavoriteItem) => Promise<void>;
  deleteFavorite: (houseCode: string, favoriteId: string) => Promise<void>;
  addPurchaseHistoryEntries: (
    houseCode: string,
    entries: PurchaseHistoryEntry[],
  ) => Promise<void>;
  updatePurchaseHistoryPrice: (
    houseCode: string,
    entryId: string,
    payload: {
      price: number;
      unitPrice: number;
      quantity?: number;
      unit?: PurchaseHistoryEntry['unit'];
    },
  ) => Promise<void>;
  removePurchaseHistoryEntries: (
    houseCode: string,
    entryIds: string[],
  ) => Promise<void>;
  upsertForecasts: (
    houseCode: string,
    forecasts: ItemForecastRecord[],
  ) => Promise<void>;
}

const firestoreRepository: HouseholdRepository = {
  subscribeShoppingList(houseCode, onData, onError) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.subscribeShoppingList(houseCode, onData);

    const colRef = collection(db, 'households', houseCode, 'shoppingItems');
    const q = query(colRef, orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snap) => {
        const items: ShoppingItem[] = [];
        snap.forEach((docSnap) => {
          const parsed = ShoppingItemSchema.safeParse({
            ...docSnap.data(),
            id: docSnap.id,
          });
          if (parsed.success) {
            items.push(parsed.data);
          } else {
            console.warn(
              '[Firestore] Item ignorado na validação Zod:',
              docSnap.id,
              parsed.error.flatten(),
            );
          }
        });
        onData(items);
      },
      (err) => onError?.(err),
    );
  },

  subscribeFavorites(houseCode, onData, onError) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.subscribeFavorites(houseCode, onData);

    const colRef = collection(db, 'households', houseCode, 'favorites');
    const q = query(colRef, orderBy('name', 'asc'));
    return onSnapshot(
      q,
      (snap) => {
        const items: FavoriteItem[] = [];
        snap.forEach((docSnap) => {
          const parsed = FavoriteItemSchema.safeParse({
            ...docSnap.data(),
            id: docSnap.id,
          });
          if (parsed.success) items.push(parsed.data);
        });
        onData(items);
      },
      (err) => onError?.(err),
    );
  },

  subscribePurchaseHistory(houseCode, onData, onError) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.subscribePurchaseHistory(houseCode, onData);

    const colRef = collection(db, 'households', houseCode, 'purchaseHistory');
    const q = query(colRef, orderBy('purchasedAt', 'desc'));
    return onSnapshot(
      q,
      (snap) => {
        const entries: PurchaseHistoryEntry[] = [];
        snap.forEach((docSnap) => {
          const parsed = PurchaseHistoryEntrySchema.safeParse({
            ...docSnap.data(),
            id: docSnap.id,
          });
          if (parsed.success) entries.push(parsed.data);
        });
        onData(entries);
      },
      (err) => onError?.(err),
    );
  },

  subscribeForecasts(houseCode, onData, onError) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.subscribeForecasts(houseCode, onData);

    const colRef = collection(db, 'households', houseCode, 'itemForecasts');
    const q = query(colRef, orderBy('nextPredictedDate', 'asc'));
    return onSnapshot(
      q,
      (snap) => {
        const records: ItemForecastRecord[] = [];
        snap.forEach((docSnap) => {
          const parsed = ItemForecastRecordSchema.safeParse({
            ...docSnap.data(),
            id: docSnap.id,
          });
          if (parsed.success) records.push(parsed.data);
        });
        onData(records);
      },
      (err) => onError?.(err),
    );
  },

  async upsertShoppingItem(houseCode, item) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.upsertShoppingItem(houseCode, item);
    const validated = ShoppingItemSchema.parse(item);
    // Garante ausência de `undefined` no payload enviado ao Firestore
    const payload = {
      ...validated,
      checkedBy: validated.checked ? (validated.checkedBy ?? null) : null,
      checkedAt: validated.checked ? (validated.checkedAt ?? null) : null,
    };
    await setDoc(
      doc(db, 'households', houseCode, 'shoppingItems', validated.id),
      payload,
      { merge: true },
    );
  },

  async toggleShoppingItemCheck(houseCode, itemId, payload) {
    const db = getFirestoreDb();
    if (!db) {
      return demoRepository.toggleShoppingItemCheck(houseCode, itemId, payload);
    }
    await updateDoc(
      doc(db, 'households', houseCode, 'shoppingItems', itemId),
      {
        checked: payload.checked,
        checkedBy: payload.checked ? payload.checkedBy : null,
        checkedAt: payload.checked ? payload.checkedAt : null,
        updatedAt: payload.updatedAt,
      },
    );
  },

  async updateShoppingItemFields(houseCode, itemId, payload) {
    const db = getFirestoreDb();
    if (!db) {
      return demoRepository.updateShoppingItemFields(houseCode, itemId, payload);
    }
    await updateDoc(
      doc(db, 'households', houseCode, 'shoppingItems', itemId),
      {
        name: payload.name,
        normalizedName: payload.normalizedName,
        quantity: payload.quantity,
        unit: payload.unit,
        category: payload.category,
        updatedAt: payload.updatedAt,
      },
    );
  },

  async updateScannedShoppingItem(houseCode, itemId, payload) {
    const db = getFirestoreDb();
    if (!db) {
      return demoRepository.updateScannedShoppingItem(houseCode, itemId, payload);
    }
    await updateDoc(
      doc(db, 'households', houseCode, 'shoppingItems', itemId),
      {
        quantity: payload.quantity,
        unit: payload.unit,
        unitPrice: payload.unitPrice,
        checked: payload.checked,
        checkedBy: payload.checkedBy,
        checkedAt: payload.checkedAt,
        updatedAt: payload.updatedAt,
      },
    );
  },

  async deleteShoppingItem(houseCode, itemId) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.deleteShoppingItem(houseCode, itemId);
    await deleteDoc(doc(db, 'households', houseCode, 'shoppingItems', itemId));
  },

  async removeShoppingItems(houseCode, itemIds) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.removeShoppingItems(houseCode, itemIds);
    const batch = writeBatch(db);
    for (const id of itemIds) {
      batch.delete(doc(db, 'households', houseCode, 'shoppingItems', id));
    }
    await batch.commit();
  },

  async upsertFavorite(houseCode, fav) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.upsertFavorite(houseCode, fav);
    const validated = FavoriteItemSchema.parse(fav);
    await setDoc(
      doc(db, 'households', houseCode, 'favorites', validated.id),
      validated,
      { merge: true },
    );
  },

  async deleteFavorite(houseCode, favoriteId) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.deleteFavorite(houseCode, favoriteId);
    await deleteDoc(doc(db, 'households', houseCode, 'favorites', favoriteId));
  },

  async addPurchaseHistoryEntries(houseCode, entries) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.addPurchaseHistoryEntries(houseCode, entries);
    const batch = writeBatch(db);
    for (const entry of entries) {
      const validated = PurchaseHistoryEntrySchema.parse(entry);
      batch.set(
        doc(db, 'households', houseCode, 'purchaseHistory', validated.id),
        validated,
      );
    }
    await batch.commit();
  },

  async updatePurchaseHistoryPrice(houseCode, entryId, payload) {
    const db = getFirestoreDb();
    if (!db) {
      return demoRepository.updatePurchaseHistoryPrice(houseCode, entryId, payload);
    }
    const updatePayload: {
      price: number;
      unitPrice: number;
      quantity?: number;
      unit?: PurchaseHistoryEntry['unit'];
    } = {
      price: payload.price,
      unitPrice: payload.unitPrice,
    };
    if (typeof payload.quantity === 'number' && payload.quantity > 0) {
      updatePayload.quantity = payload.quantity;
    }
    if (payload.unit) {
      updatePayload.unit = payload.unit;
    }
    await updateDoc(
      doc(db, 'households', houseCode, 'purchaseHistory', entryId),
      updatePayload,
    );
  },

  async removePurchaseHistoryEntries(houseCode, entryIds) {
    if (entryIds.length === 0) return;
    const db = getFirestoreDb();
    if (!db) {
      return demoRepository.removePurchaseHistoryEntries(houseCode, entryIds);
    }
    const batch = writeBatch(db);
    for (const id of entryIds) {
      batch.delete(doc(db, 'households', houseCode, 'purchaseHistory', id));
    }
    await batch.commit();
  },

  async upsertForecasts(houseCode, forecasts) {
    const db = getFirestoreDb();
    if (!db) return demoRepository.upsertForecasts(houseCode, forecasts);
    const batch = writeBatch(db);
    for (const forecast of forecasts) {
      const validated = ItemForecastRecordSchema.parse(forecast);
      batch.set(
        doc(db, 'households', houseCode, 'itemForecasts', validated.id),
        validated,
        { merge: true },
      );
    }
    await batch.commit();
  },
};

export function getHouseholdRepository(mode: StorageMode): HouseholdRepository {
  if (mode === 'demo') {
    return demoRepository;
  }
  return firestoreRepository;
}

/**
 * Tenta sincronizar escritas pendentes no Firestore quando a rede volta no 5G.
 * Nunca trava a UI em caso de timeout/offline.
 */
export async function flushPendingSync(mode: StorageMode): Promise<void> {
  if (mode !== 'firebase') return;
  const db = getFirestoreDb();
  if (!db) return;
  try {
    await Promise.race([
      waitForPendingWrites(db),
      new Promise<void>((resolve) => window.setTimeout(resolve, 3500)),
    ]);
  } catch (err) {
    console.warn('[Firestore] Aviso ao aguardar escritas pendentes:', err);
  }
}
