import { z } from 'zod';

export const CATEGORY_LIST = [
  'hortifruti',
  'acougue',
  'laticinios',
  'mercearia',
  'bebidas',
  'limpeza',
  'higiene',
  'outros',
] as const;

export const CategorySchema = z.enum(CATEGORY_LIST);
export type CategoryId = z.infer<typeof CategorySchema>;

export const UNIT_LIST = ['un', 'kg', 'g', 'L', 'ml', 'pct', 'cx', 'dz'] as const;
export const UnitSchema = z.enum(UNIT_LIST);
export type UnitType = z.infer<typeof UnitSchema>;

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  emoji: string;
  order: number;
}

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  hortifruti: { id: 'hortifruti', label: 'Hortifrúti', emoji: '🥦', order: 1 },
  acougue: { id: 'acougue', label: 'Açougue', emoji: '🥩', order: 2 },
  laticinios: { id: 'laticinios', label: 'Laticínios', emoji: '🥛', order: 3 },
  mercearia: { id: 'mercearia', label: 'Mercearia', emoji: '🥫', order: 4 },
  bebidas: { id: 'bebidas', label: 'Bebidas', emoji: '🥤', order: 5 },
  limpeza: { id: 'limpeza', label: 'Limpeza', emoji: '🧼', order: 6 },
  higiene: { id: 'higiene', label: 'Higiene', emoji: '🪥', order: 7 },
  outros: { id: 'outros', label: 'Outros', emoji: '🛒', order: 8 },
};

export const ShoppingItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  normalizedName: z.string().min(1),
  category: CategorySchema,
  quantity: z.number().positive().default(1),
  unit: UnitSchema.default('un'),
  /** Preço unitário informado via botão R$ (0 quando não informado) */
  unitPrice: z.number().min(0).default(0),
  checked: z.boolean(),
  addedBy: z.string().min(1),
  checkedBy: z.string().nullable().optional(),
  checkedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ShoppingItem = z.infer<typeof ShoppingItemSchema>;

export const FavoriteItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  normalizedName: z.string().min(1),
  category: CategorySchema,
  defaultQuantity: z.number().positive().default(1),
  unit: UnitSchema.default('un'),
  lastPrice: z.number().min(0).default(0),
  updatedAt: z.string(),
});

export type FavoriteItem = z.infer<typeof FavoriteItemSchema>;

export const PurchaseHistoryEntrySchema = z.object({
  id: z.string().min(1),
  tripId: z.string().nullable().optional(),
  rawName: z.string().min(1),
  canonicalName: z.string().min(1),
  category: CategorySchema.catch('mercearia'),
  quantity: z.number().positive().default(1),
  unit: UnitSchema.default('un'),
  unitPrice: z.number().min(0).default(0),
  /** Valor total pago no item (null quando sem preço informado) */
  price: z.number().min(0).nullable().optional(),
  purchasedAt: z.string(),
  purchasedBy: z.string().min(1),
  addedBy: z.string().nullable().optional(),
  checkedBy: z.string().nullable().optional(),
});

export type PurchaseHistoryEntry = z.infer<typeof PurchaseHistoryEntrySchema>;

export const ForecastConfidenceSchema = z.enum(['baixa', 'média', 'alta']);
export type ForecastConfidence = z.infer<typeof ForecastConfidenceSchema>;

export const ItemForecastRecordSchema = z.object({
  id: z.string().min(1),
  canonicalName: z.string().min(1),
  displayName: z.string().min(1),
  category: CategorySchema.catch('mercearia'),
  unit: UnitSchema.default('un'),
  lastQuantity: z.number().positive().default(1),
  averageCycleDays: z.number().positive(),
  lastPurchasedAt: z.string(),
  nextPredictedDate: z.string(),
  cyclesCount: z.number().int().min(2),
  confidence: ForecastConfidenceSchema,
  aiNote: z.string(),
  calendarEventId: z.string().optional(),
  updatedAt: z.string(),
});

export type ItemForecastRecord = z.infer<typeof ItemForecastRecordSchema>;
