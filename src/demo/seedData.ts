import type {
  FavoriteItem,
  ItemForecastRecord,
  PurchaseHistoryEntry,
  ShoppingItem,
} from '@/shared/types/domain';
import { addDaysIso, daysAgoIso } from '@/shared/utils/dateUtils';
import { normalizeText } from '@/shared/utils/normalizeText';

export interface DemoHouseholdData {
  shoppingItems: ShoppingItem[];
  favorites: FavoriteItem[];
  purchaseHistory: PurchaseHistoryEntry[];
  itemForecasts: ItemForecastRecord[];
}

/**
 * Seed obrigatório do Modo Demo:
 * - 6 itens na lista ativa (2 já no carrinho)
 * - 8 itens nos Frequentes
 * - 3 itens com histórico de 2+ compras passadas já populados na aba Previsões
 *   (1 atrasado, 1 acabando em 2 dias, 1 em dia)
 */
export function createSeedData(): DemoHouseholdData {
  const now = new Date().toISOString();

  // 6 itens na lista ativa (4 pendentes + 2 já no carrinho)
  const shoppingItems: ShoppingItem[] = [
    {
      id: 'item-1',
      name: 'Banana Prata',
      normalizedName: normalizeText('Banana Prata'),
      category: 'hortifruti',
      quantity: 1,
      unit: 'kg',
      unitPrice: 7.49,
      checked: false,
      addedBy: 'Camila',
      createdAt: daysAgoIso(1),
      updatedAt: now,
    },
    {
      id: 'item-2',
      name: 'Peito de Frango Filé',
      normalizedName: normalizeText('Peito de Frango Filé'),
      category: 'acougue',
      quantity: 2,
      unit: 'kg',
      unitPrice: 22.9,
      checked: false,
      addedBy: 'Rafael',
      createdAt: daysAgoIso(1),
      updatedAt: now,
    },
    {
      id: 'item-3',
      name: 'Queijo Mussarela',
      normalizedName: normalizeText('Queijo Mussarela'),
      category: 'laticinios',
      quantity: 1,
      unit: 'pct',
      unitPrice: 18.5,
      checked: false,
      addedBy: 'Camila',
      createdAt: daysAgoIso(1),
      updatedAt: now,
    },
    {
      id: 'item-4',
      name: 'Detergente Neutro',
      normalizedName: normalizeText('Detergente Neutro'),
      category: 'limpeza',
      quantity: 2,
      unit: 'un',
      unitPrice: 2.89,
      checked: false,
      addedBy: 'Rafael',
      createdAt: daysAgoIso(1),
      updatedAt: now,
    },
    {
      id: 'item-5',
      name: 'Tomate Italiano',
      normalizedName: normalizeText('Tomate Italiano'),
      category: 'hortifruti',
      quantity: 1,
      unit: 'kg',
      unitPrice: 8.9,
      checked: true,
      addedBy: 'Camila',
      checkedBy: 'Rafael',
      checkedAt: now,
      createdAt: daysAgoIso(1),
      updatedAt: now,
    },
    {
      id: 'item-6',
      name: 'Água com Gás 1,5L',
      normalizedName: normalizeText('Água com Gás 1,5L'),
      category: 'bebidas',
      quantity: 4,
      unit: 'un',
      unitPrice: 3.49,
      checked: true,
      addedBy: 'Rafael',
      checkedBy: 'Camila',
      checkedAt: now,
      createdAt: daysAgoIso(1),
      updatedAt: now,
    },
  ];

  // 8 itens nos Frequentes
  const favorites: FavoriteItem[] = [
    {
      id: 'fav-1',
      name: 'Leite Integral 1L',
      normalizedName: normalizeText('Leite Integral 1L'),
      category: 'laticinios',
      defaultQuantity: 6,
      unit: 'un',
      lastPrice: 5.49,
      updatedAt: now,
    },
    {
      id: 'fav-2',
      name: 'Café Torrado 500g',
      normalizedName: normalizeText('Café Torrado 500g'),
      category: 'mercearia',
      defaultQuantity: 1,
      unit: 'pct',
      lastPrice: 24.9,
      updatedAt: now,
    },
    {
      id: 'fav-3',
      name: 'Arroz Tipo 1 5kg',
      normalizedName: normalizeText('Arroz Tipo 1 5kg'),
      category: 'mercearia',
      defaultQuantity: 1,
      unit: 'pct',
      lastPrice: 29.9,
      updatedAt: now,
    },
    {
      id: 'fav-4',
      name: 'Peito de Frango Filé',
      normalizedName: normalizeText('Peito de Frango Filé'),
      category: 'acougue',
      defaultQuantity: 2,
      unit: 'kg',
      lastPrice: 22.9,
      updatedAt: now,
    },
    {
      id: 'fav-5',
      name: 'Banana Prata',
      normalizedName: normalizeText('Banana Prata'),
      category: 'hortifruti',
      defaultQuantity: 1,
      unit: 'kg',
      lastPrice: 7.49,
      updatedAt: now,
    },
    {
      id: 'fav-6',
      name: 'Detergente Neutro',
      normalizedName: normalizeText('Detergente Neutro'),
      category: 'limpeza',
      defaultQuantity: 2,
      unit: 'un',
      lastPrice: 2.89,
      updatedAt: now,
    },
    {
      id: 'fav-7',
      name: 'Papel Higiênico 12un',
      normalizedName: normalizeText('Papel Higiênico 12un'),
      category: 'higiene',
      defaultQuantity: 1,
      unit: 'pct',
      lastPrice: 21.9,
      updatedAt: now,
    },
    {
      id: 'fav-8',
      name: 'Água com Gás 1,5L',
      normalizedName: normalizeText('Água com Gás 1,5L'),
      category: 'bebidas',
      defaultQuantity: 4,
      unit: 'un',
      lastPrice: 3.49,
      updatedAt: now,
    },
  ];

  // Histórico de 2+ compras em datas distintas para 3 itens-chave
  const cafeLast = daysAgoIso(17);
  const leiteLast = daysAgoIso(5);
  const arrozLast = daysAgoIso(10);

  const purchaseHistory: PurchaseHistoryEntry[] = [
    // Café: 3 compras (há 45d, há 31d, há 17d -> ciclo médio 14d -> atrasado 3d)
    {
      id: 'ph-cafe-1',
      tripId: 'trip_demo_45d',
      rawName: 'Café Melitta 500g',
      canonicalName: 'cafe',
      category: 'mercearia',
      quantity: 1,
      unit: 'pct',
      unitPrice: 23.9,
      price: 23.9,
      purchasedAt: daysAgoIso(45),
      purchasedBy: 'Rafael',
      checkedBy: 'Rafael',
    },
    {
      id: 'ph-cafe-2',
      tripId: 'trip_demo_31d',
      rawName: 'Café Pilão Tradicional 500g',
      canonicalName: 'cafe',
      category: 'mercearia',
      quantity: 1,
      unit: 'pct',
      unitPrice: 24.5,
      price: 24.5,
      purchasedAt: daysAgoIso(31),
      purchasedBy: 'Camila',
      checkedBy: 'Camila',
    },
    {
      id: 'ph-cafe-3',
      tripId: 'trip_demo_17d',
      rawName: 'Café Torrado 500g',
      canonicalName: 'cafe',
      category: 'mercearia',
      quantity: 1,
      unit: 'pct',
      unitPrice: 24.9,
      price: 24.9,
      purchasedAt: cafeLast,
      purchasedBy: 'Rafael',
      checkedBy: 'Rafael',
    },

    // Leite: 3 compras (há 19d, há 12d, há 5d -> ciclo médio 7d -> acaba em 2 dias)
    {
      id: 'ph-leite-1',
      tripId: 'trip_demo_19d',
      rawName: 'Leite Piracanjuba Integral 1L',
      canonicalName: 'leite',
      category: 'laticinios',
      quantity: 6,
      unit: 'un',
      unitPrice: 5.29,
      price: 31.74,
      purchasedAt: daysAgoIso(19),
      purchasedBy: 'Camila',
      checkedBy: 'Camila',
    },
    {
      id: 'ph-leite-2',
      tripId: 'trip_demo_12d',
      rawName: 'Leite Italac Integral 1L',
      canonicalName: 'leite',
      category: 'laticinios',
      quantity: 6,
      unit: 'un',
      unitPrice: 5.39,
      price: 32.34,
      purchasedAt: daysAgoIso(12),
      purchasedBy: 'Rafael',
      checkedBy: 'Rafael',
    },
    {
      id: 'ph-leite-3',
      tripId: 'trip_demo_5d',
      rawName: 'Leite Integral 1L',
      canonicalName: 'leite',
      category: 'laticinios',
      quantity: 6,
      unit: 'un',
      unitPrice: 5.49,
      price: 32.94,
      purchasedAt: leiteLast,
      purchasedBy: 'Camila',
      checkedBy: 'Camila',
    },

    // Arroz: 2 compras (há 38d, há 10d -> ciclo médio 28d -> em dia, faltam 18 dias)
    {
      id: 'ph-arroz-1',
      tripId: 'trip_demo_38d',
      rawName: 'Arroz Camil 5kg',
      canonicalName: 'arroz',
      category: 'mercearia',
      quantity: 1,
      unit: 'pct',
      unitPrice: 28.9,
      price: 28.9,
      purchasedAt: daysAgoIso(38),
      purchasedBy: 'Rafael',
      checkedBy: 'Rafael',
    },
    {
      id: 'ph-arroz-2',
      tripId: 'trip_demo_10d',
      rawName: 'Arroz Tipo 1 5kg',
      canonicalName: 'arroz',
      category: 'mercearia',
      quantity: 1,
      unit: 'pct',
      unitPrice: 29.9,
      price: 29.9,
      purchasedAt: arrozLast,
      purchasedBy: 'Camila',
      checkedBy: 'Camila',
    },
  ];

  // 3 itens já populados na aba Previsões (1 atrasado, 1 acabando em 2 dias, 1 em dia)
  const itemForecasts: ItemForecastRecord[] = [
    {
      id: 'cafe',
      canonicalName: 'cafe',
      displayName: 'Café Torrado 500g',
      category: 'mercearia',
      unit: 'pct',
      lastQuantity: 1,
      averageCycleDays: 14,
      lastPurchasedAt: cafeLast,
      nextPredictedDate: addDaysIso(cafeLast, 14),
      cyclesCount: 3,
      confidence: 'alta',
      aiNote: 'Vocês compram 1 pct a cada 14 dias. Provavelmente já está no fim!',
      updatedAt: now,
    },
    {
      id: 'leite',
      canonicalName: 'leite',
      displayName: 'Leite Integral 1L',
      category: 'laticinios',
      unit: 'un',
      lastQuantity: 6,
      averageCycleDays: 7,
      lastPurchasedAt: leiteLast,
      nextPredictedDate: addDaysIso(leiteLast, 7),
      cyclesCount: 3,
      confidence: 'alta',
      aiNote: 'Ritmo constante de 6L por semana. Ideal repor nos próximos 2 dias.',
      updatedAt: now,
    },
    {
      id: 'arroz',
      canonicalName: 'arroz',
      displayName: 'Arroz Tipo 1 5kg',
      category: 'mercearia',
      unit: 'pct',
      lastQuantity: 1,
      averageCycleDays: 28,
      lastPurchasedAt: arrozLast,
      nextPredictedDate: addDaysIso(arrozLast, 28),
      cyclesCount: 2,
      confidence: 'média',
      aiNote: 'Estoque tranquilo — última compra há 10 dias para um ciclo de ~4 semanas.',
      updatedAt: now,
    },
  ];

  return { shoppingItems, favorites, purchaseHistory, itemForecasts };
}
