import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import {
  CATEGORIES,
  CATEGORY_LIST,
  CategorySchema,
  UNIT_LIST,
  UnitSchema,
  type CategoryId,
  type ShoppingItem,
  type UnitType,
} from '@/shared/types/domain';
import { getDefaultUnitForCategory } from '@/shared/utils/classifyCategory';
import { cn } from '@/shared/utils/cn';

const EditItemSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do item.').max(80),
  quantity: z.number().positive('Quantidade deve ser maior que zero.'),
  unit: UnitSchema,
  category: CategorySchema,
});

export type EditItemValues = z.infer<typeof EditItemSchema>;

interface EditItemSheetProps {
  item: ShoppingItem | null;
  onClose: () => void;
  onSave: (itemId: string, values: EditItemValues) => Promise<void>;
}

export function EditItemSheet({ item, onClose, onSave }: EditItemSheetProps) {
  const [name, setName] = useState('');
  const [qtyText, setQtyText] = useState('1');
  const [unit, setUnit] = useState<UnitType>('un');
  const [category, setCategory] = useState<CategoryId>('outros');
  const [isUnitManual, setIsUnitManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!item) return;
    setName(item.name);
    setQtyText(String(item.quantity).replace('.', ','));
    setUnit(item.unit);
    setCategory(item.category);
    setIsUnitManual(false);
    setError(null);
  }, [item?.id]);

  if (!item) return null;

  const handleCategoryChange = (nextCategory: CategoryId) => {
    setCategory(nextCategory);
    if (!isUnitManual) {
      setUnit(getDefaultUnitForCategory(nextCategory));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsedQty = Number.parseFloat(qtyText.trim().replace(',', '.'));
    const parsed = EditItemSchema.safeParse({
      name,
      quantity: Number.isFinite(parsedQty) ? parsedQty : 0,
      unit,
      category,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Verifique os campos.');
      return;
    }

    setSaving(true);
    try {
      await onSave(item.id, parsed.data);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={Boolean(item)}
      onClose={onClose}
      title="Editar Item"
      subtitle={`Adicionado por ${item.addedBy}${item.checked && item.checkedBy ? ` • Pego por ${item.checkedBy}` : ''}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#b0b0b0] mb-1.5">
            Nome do Item
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Picadinho"
            className="w-full h-12 px-3.5 rounded-xl bg-[#212121] border border-[#4a4a4a] text-sm font-semibold text-[#f5f5f5] placeholder:text-[#7c7c7c] focus:border-[#10b981] outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#b0b0b0] mb-1.5">
              Quantidade
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={qtyText}
              onChange={(e) => setQtyText(e.target.value.replace(/[^0-9.,]/g, ''))}
              placeholder={unit === 'kg' ? '0,5' : '1'}
              className="w-full h-12 px-3.5 rounded-xl bg-[#212121] border border-[#4a4a4a] text-base font-bold text-[#f5f5f5] placeholder:text-[#7c7c7c] focus:border-[#10b981] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#b0b0b0] mb-1.5">
              Unidade
            </label>
            <select
              value={unit}
              onChange={(e) => {
                setUnit(e.target.value as UnitType);
                setIsUnitManual(true);
              }}
              className="w-full h-12 px-3 rounded-xl bg-[#212121] border border-[#4a4a4a] text-sm font-bold text-[#10b981] focus:border-[#10b981] outline-none cursor-pointer"
            >
              {UNIT_LIST.map((u) => (
                <option key={u} value={u} className="bg-[#212121] text-[#f5f5f5]">
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#b0b0b0] mb-2">
            Categoria
          </label>
          <div className="grid grid-cols-2 gap-2">
            {CATEGORY_LIST.map((catId) => {
              const meta = CATEGORIES[catId];
              const active = category === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => handleCategoryChange(catId)}
                  className={cn(
                    'min-h-12 flex items-center gap-2 px-3 rounded-xl border text-left text-xs font-semibold transition-colors cursor-pointer',
                    active
                      ? 'bg-[#10b981]/20 border-[#10b981] text-[#f5f5f5]'
                      : 'bg-[#3c3c3c] border-[#4a4a4a] text-[#d4d4d4] hover:bg-[#444444]',
                  )}
                >
                  <span className="text-base leading-none">{meta.emoji}</span>
                  <span className="truncate">{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {error ? (
          <p className="text-xs font-semibold text-[#fca5a5] bg-[#ef4444]/15 border border-[#ef4444]/40 px-3 py-2 rounded-xl">
            {error}
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <Button type="button" variant="secondary" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="lg" isLoading={saving}>
            Salvar Alterações
          </Button>
        </div>
      </form>
    </BottomSheet>
  );
}
